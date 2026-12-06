// Descarga el catálogo completo de tienda.mercadona.es y lo guarda en catalogo.json.
// Lo ejecuta GitHub cada noche (ver .github/workflows/catalogo.yml).
// Para no pedir 4.000 fichas cada noche, los códigos de barras ya conocidos se reutilizan
// del catálogo anterior: solo se piden las fichas de productos nuevos.

import { readFile, writeFile } from 'node:fs/promises';

const BASE = 'https://tienda.mercadona.es/api';
const SALIDA = new URL('../catalogo.json', import.meta.url);
const PAUSA_MS = 250;         // espera entre peticiones, para no saturar la web
const MAX_FICHAS = 5000;      // tope de fichas nuevas por ejecución

const espera = ms => new Promise(r => setTimeout(r, ms));

async function pide(ruta, intentos = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(BASE + ruta + (ruta.includes('?') ? '&' : '?') + 'lang=es', {
        headers: { 'Accept': 'application/json', 'User-Agent': 'LaDespensa/1.0 (app familiar)' }
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} en ${ruta}`);
      return await r.json();
    } catch (e) {
      if (i >= intentos) throw e;
      await espera(2000 * i);
    }
  }
}

// Recorre subcategorías anidadas y saca todos los productos con su subsección
function* productosDe(nodo, sub) {
  for (const p of nodo.products || []) yield [p, sub];
  for (const c of nodo.categories || []) yield* productosDe(c, c.name || sub);
}

async function main() {
  // EANs ya conocidos de la ejecución anterior
  const eanConocido = {};
  try {
    const viejo = JSON.parse(await readFile(SALIDA, 'utf8'));
    for (const p of viejo.productos) if (p[8]) eanConocido[p[0]] = p[8];
  } catch { /* primera vez */ }

  const raiz = await pide('/categories/');
  const secciones = [], subs = [], productos = [], vistos = new Set();
  const idx = (arr, v) => { let i = arr.indexOf(v); if (i < 0) { arr.push(v); i = arr.length - 1; } return i; };

  for (const grupo of raiz.results) {
    for (const cat of grupo.categories) {
      const datos = await pide(`/categories/${cat.id}/`);
      await espera(PAUSA_MS);
      for (const [p, sub] of productosDe(datos, cat.name)) {
        if (vistos.has(p.id) || p.published === false) continue;
        vistos.add(p.id);
        const pi = p.price_instructions || {};
        productos.push([
          p.id,
          p.display_name,
          idx(secciones, grupo.name),
          idx(subs, sub || cat.name),
          (p.thumbnail || '').replace('https://prod-mercadona.imgix.net/images/', '').replace(/\?.*$/, ''),
          +pi.unit_price || null,
          pi.unit_size ?? null,
          pi.size_format || '',
          eanConocido[p.id] || '',
          pi.price_decreased && pi.previous_unit_price ? +pi.previous_unit_price : null
        ]);
      }
    }
    console.log(`${grupo.name}: ${productos.length} productos acumulados`);
  }

  // Fichas de productos nuevos, para obtener su código de barras
  const sinEan = productos.filter(p => !p[8]).slice(0, MAX_FICHAS);
  console.log(`Pidiendo ${sinEan.length} fichas nuevas…`);
  let n = 0;
  for (const p of sinEan) {
    try { p[8] = (await pide(`/products/${p[0]}/`)).ean || ''; } catch (e) { console.warn(e.message); }
    if (++n % 250 === 0) console.log(`  ${n}/${sinEan.length}`);
    await espera(PAUSA_MS);
  }

  if (productos.length < 500) throw new Error(`Solo ${productos.length} productos: algo ha fallado, no guardo nada`);

  const fecha = new Date().toISOString().slice(0, 10);
  await writeFile(SALIDA, JSON.stringify({ fecha, secciones, subs, productos }));
  console.log(`Guardados ${productos.length} productos (${productos.filter(p => p[8]).length} con código de barras).`);
}

main().catch(e => { console.error(e); process.exit(1); });
