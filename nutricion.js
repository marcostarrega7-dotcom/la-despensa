// ===== Cálculo nutricional de recetas =====
// Cada ingrediente se pasa a gramos y se multiplica por sus valores por 100 g.
// Los valores salen de Open Food Facts (productos envasados) o de esta tabla de valores
// medios para alimentos frescos (fuentes: BEDCA / USDA, redondeados).

// palabra: [kcal, proteínas, hidratos, azúcares, grasas, fibra, sal, peso de una unidad en g]
const FRESCOS = {
  'platano': [89, 1.1, 23, 12, 0.3, 2.6, 0, 120], 'banana': [89, 1.1, 23, 12, 0.3, 2.6, 0, 120],
  'manzana': [52, 0.3, 14, 10, 0.2, 2.4, 0, 180], 'pera': [57, 0.4, 15, 10, 0.1, 3.1, 0, 170],
  'naranja': [47, 0.9, 12, 9, 0.1, 2.4, 0, 200], 'mandarina': [53, 0.8, 13, 11, 0.3, 1.8, 0, 80],
  'limon': [29, 1.1, 9, 2.5, 0.3, 2.8, 0, 100], 'lima': [30, 0.7, 10, 1.7, 0.2, 2.8, 0, 60],
  'uva': [69, 0.7, 18, 16, 0.2, 0.9, 0, 5], 'fresa': [32, 0.7, 7.7, 4.9, 0.3, 2, 0, 15],
  'melon': [34, 0.8, 8, 8, 0.2, 0.9, 0, null], 'sandia': [30, 0.6, 7.6, 6.2, 0.2, 0.4, 0, null],
  'kiwi': [61, 1.1, 15, 9, 0.5, 3, 0, 75], 'aguacate': [160, 2, 9, 0.7, 15, 7, 0, 170],
  'pina': [50, 0.5, 13, 10, 0.1, 1.4, 0, null], 'mango': [60, 0.8, 15, 14, 0.4, 1.6, 0, 300],
  'arandano': [57, 0.7, 14, 10, 0.3, 2.4, 0, null], 'frambuesa': [52, 1.2, 12, 4.4, 0.7, 6.5, 0, null],
  'cereza': [63, 1.1, 16, 13, 0.2, 2.1, 0, 8], 'granada': [83, 1.7, 19, 14, 1.2, 4, 0, 250],
  'kaki': [70, 0.6, 19, 13, 0.2, 3.6, 0, 200], 'caqui': [70, 0.6, 19, 13, 0.2, 3.6, 0, 200],
  'tomate': [18, 0.9, 3.9, 2.6, 0.2, 1.2, 0, 120], 'lechuga': [15, 1.4, 2.9, 0.8, 0.2, 1.3, 0, null],
  'cebolla': [40, 1.1, 9.3, 4.2, 0.1, 1.7, 0, 150], 'cebolleta': [32, 1.8, 7.3, 2.3, 0.2, 2.6, 0, 60],
  'ajo': [149, 6.4, 33, 1, 0.5, 2.1, 0, 5], 'patata': [77, 2, 17, 0.8, 0.1, 2.2, 0, 200],
  'batata': [86, 1.6, 20, 4.2, 0.1, 3, 0, 250], 'boniato': [86, 1.6, 20, 4.2, 0.1, 3, 0, 250],
  'zanahoria': [41, 0.9, 10, 4.7, 0.2, 2.8, 0, 80], 'pimiento': [31, 1, 6, 4.2, 0.3, 2.1, 0, 150],
  'calabacin': [17, 1.2, 3.1, 2.5, 0.3, 1, 0, 250], 'berenjena': [25, 1, 6, 3.5, 0.2, 3, 0, 300],
  'pepino': [15, 0.7, 3.6, 1.7, 0.1, 0.5, 0, 250], 'brocoli': [34, 2.8, 7, 1.7, 0.4, 2.6, 0, null],
  'coliflor': [25, 1.9, 5, 1.9, 0.3, 2, 0, null], 'espinaca': [23, 2.9, 3.6, 0.4, 0.4, 2.2, 0, null],
  'acelga': [19, 1.8, 3.7, 1.1, 0.2, 1.6, 0, null], 'champinon': [22, 3.1, 3.3, 2, 0.3, 1, 0, 15],
  'seta': [33, 3.3, 6, 1, 0.4, 2.3, 0, null], 'judia verde': [31, 1.8, 7, 3.3, 0.2, 2.7, 0, null],
  'calabaza': [26, 1, 6.5, 2.8, 0.1, 0.5, 0, null], 'puerro': [61, 1.5, 14, 3.9, 0.3, 1.8, 0, 150],
  'apio': [16, 0.7, 3, 1.3, 0.2, 1.6, 0, 40], 'alcachofa': [47, 3.3, 11, 1, 0.2, 5.4, 0, 120],
  'esparrago': [20, 2.2, 3.9, 1.9, 0.1, 2.1, 0, 15], 'maiz': [86, 3.3, 19, 6.3, 1.4, 2, 0, null],
  'guisante': [81, 5.4, 14, 5.7, 0.4, 5.7, 0, null], 'repollo': [25, 1.3, 5.8, 3.2, 0.1, 2.5, 0, null],
  'col': [25, 1.3, 5.8, 3.2, 0.1, 2.5, 0, null], 'perejil': [36, 3, 6.3, 0.9, 0.8, 3.3, 0, null],
  'remolacha': [43, 1.6, 10, 7, 0.2, 2.8, 0, 100], 'rabanito': [16, 0.7, 3.4, 1.9, 0.1, 1.6, 0, 10],
  'jengibre': [80, 1.8, 18, 1.7, 0.8, 2, 0, null], 'yuca': [160, 1.4, 38, 1.7, 0.3, 1.8, 0, null],
  // Básicos que se suelen escribir a mano
  'huevo': [143, 12.6, 0.7, 0.4, 9.5, 0, 0.36, 55],
  'aceite': [884, 0, 0, 0, 100, 0, 0, null], 'mantequilla': [717, 0.9, 0.1, 0.1, 81, 0, 0.03, null],
  'azucar': [400, 0, 100, 100, 0, 0, 0, null], 'harina': [364, 10, 76, 0.3, 1, 2.7, 0, null],
  'sal': [0, 0, 0, 0, 0, 0, 100, null], 'agua': [0, 0, 0, 0, 0, 0, 0, null],
  'leche': [64, 3.3, 4.8, 4.8, 3.6, 0, 0.1, null], 'arroz': [354, 7, 79, 0.2, 0.6, 1.4, 0, null],
  'pasta': [358, 12.5, 72, 3.5, 1.5, 3, 0, null], 'pan': [265, 9, 49, 5, 3.2, 2.7, 1.2, null],
};

const n0 = v => +v || 0;

// Valores por 100 g buscando por palabras del nombre (para frescos y cosas escritas a mano)
function nutricionPorTexto(texto) {
  const t = ' ' + normaliza(texto).replace(/[^a-z0-9 ]/g, ' ') + ' ';
  for (const [clave, v] of Object.entries(FRESCOS).sort((a, b) => b[0].length - a[0].length)) {
    const formas = [clave, clave + 's', clave + 'es'];
    if (formas.some(f => t.includes(' ' + f + ' '))) {
      const [kcal, prot, hc, azu, gra, fib, sal, pesoUd] = v;
      return { kcal, prot, hc, azu, gra, fib, sal, pesoUd, fuente: 'aprox' };
    }
  }
  return null;
}

// --- Unidades de cada ingrediente ---
const esFresco = p => p?.seccion === 'Fruta y verdura';
const esHuevos = p => !!p && /huevo/i.test(p.nombre) && p.unidad === 'ud';

// Peso de «un paquete» o «una pieza» del producto, en gramos
function pesoPaquete(p) {
  if (!p) return null;
  if (p.unidad === 'kg' || p.unidad === 'l') return p.tam * 1000;
  if (esHuevos(p)) return p.tam * 55;
  return null;
}
// Unidades que se pueden elegir para un ingrediente
function unidadesPara(p, texto) {
  if (!p) return ['g', 'ml', 'ud'];
  if (esHuevos(p)) return ['ud', 'paq', 'g'];
  return [p.unidad === 'l' ? 'ml' : 'g', 'paq'];
}
function nombreUnidad(u, p, n = 1) {
  if (u === 'g') return 'g';
  if (u === 'ml') return 'ml';
  if (u === 'ud') return esHuevos(p) ? (n === 1 ? 'huevo' : 'huevos') : (n === 1 ? 'unidad' : 'unidades');
  // paquete
  const peso = pesoPaquete(p);
  const pal = esFresco(p) ? (n === 1 ? 'pieza' : 'piezas') : (n === 1 ? 'paquete' : 'paquetes');
  if (!peso) return pal;
  const tam = esHuevos(p) ? `${p.tam} uds` : peso >= 1000 ? `${num(peso / 1000, 2)} ${p.unidad}` : `${Math.round(peso)} ${p.unidad === 'l' ? 'ml' : 'g'}`;
  return `${pal} (${esFresco(p) ? '≈' : ''}${tam})`;
}
const unidadPorDefecto = (p, texto) => unidadesPara(p, texto)[0];

// Recetas antiguas guardaban la cantidad como texto («400 g», «2 latas»)
function cantidadDe(ing) {
  if (ing.cantidad != null) return { cantidad: +ing.cantidad, unidad: ing.unidad || 'g' };
  const m = String(ing.cant || '').replace(',', '.').match(/^\s*(\d+(?:\.\d+)?)\s*([a-zA-Zá-ú]*)/);
  if (!m) return { cantidad: null, unidad: 'g' };
  const n = +m[1], u = m[2].toLowerCase();
  if (/^(g|gr|gramos?)$/.test(u)) return { cantidad: n, unidad: 'g' };
  if (/^kg|kilos?$/.test(u)) return { cantidad: n * 1000, unidad: 'g' };
  if (/^ml$/.test(u)) return { cantidad: n, unidad: 'ml' };
  if (/^(l|litros?)$/.test(u)) return { cantidad: n * 1000, unidad: 'ml' };
  return { cantidad: n, unidad: 'paq' };
}

// Gramos de un ingrediente (null si no se puede saber)
function gramosDe(ing, p) {
  const { cantidad, unidad } = cantidadDe(ing);
  if (!cantidad) return null;
  if (unidad === 'g' || unidad === 'ml') return cantidad;
  if (unidad === 'paq') return pesoPaquete(p) ? cantidad * pesoPaquete(p) : null;
  if (unidad === 'ud') {
    if (esHuevos(p)) return cantidad * 55;
    if (p) return pesoPaquete(p) ? cantidad * pesoPaquete(p) : null;
    const t = nutricionPorTexto(ing.texto);
    return t?.pesoUd ? cantidad * t.pesoUd : null;
  }
  return null;
}

// Valores por 100 g de un ingrediente
async function nutricionIngrediente(ing) {
  const p = POR_ID[ing.pid];
  if (p) {
    const d = await nutricion(p);
    if (d && !d.error) return d;
    if (d?.error) return d;
  }
  return nutricionPorTexto(p ? p.nombre : ing.texto);
}

// Suma de toda la receta
const CAMPOS = ['kcal', 'prot', 'hc', 'azu', 'gra', 'sat', 'fib', 'sal'];
async function calculaReceta(ingredientes, raciones = 1) {
  const total = Object.fromEntries(CAMPOS.map(c => [c, 0]));
  const sinDatos = [], tiene = {};
  let conDatos = 0, aprox = false;
  await Promise.all(ingredientes.map(async ing => {
    const p = POR_ID[ing.pid];
    if (/^\s*(sal|agua)\b/i.test(ing.texto) && !cantidadDe(ing).cantidad) { conDatos++; return; } // «sal al gusto»
    const g = gramosDe(ing, p);
    const d = g ? await nutricionIngrediente(ing) : null;
    if (!g || !d || d.error) { sinDatos.push({ texto: ing.texto, motivo: !g ? 'cantidad' : 'datos' }); return; }
    conDatos++;
    if (d.fuente === 'aprox') aprox = true;
    for (const c of CAMPOS) { total[c] += n0(d[c]) * g / 100; if (d[c] != null) tiene[c] = true; }
  }));
  const r = Math.max(1, +raciones || 1);
  const porRacion = Object.fromEntries(CAMPOS.map(c => [c, total[c] / r]));
  return { total, porRacion, conDatos, sinDatos, aprox, tiene, n: ingredientes.length };
}

// Tarjeta de nutrición de la receta (por ración)
function pintaNutriReceta(res, raciones) {
  if (!res.n) return '';
  if (!res.conDatos) return `<p class="nota">Pon cantidades a los ingredientes para calcular las calorías.</p>`;
  const d = res.porRacion;
  const kcalMacros = d.prot * 4 + d.hc * 4 + d.gra * 9 || 1;
  const pct = v => Math.round(v / kcalMacros * 100);
  const faltan = res.sinDatos.length
    ? `<p class="nota">⚠︎ Sin contar: ${res.sinDatos.map(s => `${esc(s.texto)} (${s.motivo === 'cantidad' ? 'falta la cantidad' : 'sin datos'})`).join(', ')}.</p>` : '';
  return `<div class="nutri-receta">
    <div class="nutri-titulo"><h3>Por ración</h3><span>${raciones > 1 ? `receta para ${raciones}` : ''}</span></div>
    <div class="destacados">
      <div class="dato kcal"><div class="v">${num(d.kcal, 0)}</div><div class="u">kcal</div></div>
      <div class="dato"><div class="v">${num(d.prot, 0)}<small>g</small></div><div class="u">proteína</div></div>
      <div class="dato"><div class="v">${num(d.hc, 0)}<small>g</small></div><div class="u">hidratos</div></div>
      <div class="dato"><div class="v">${num(d.gra, 0)}<small>g</small></div><div class="u">grasas</div></div>
    </div>
    <div class="barra-macros" title="Reparto de las calorías">
      <span class="m-prot" style="flex:${pct(d.prot * 4)}"></span><span class="m-hc" style="flex:${pct(d.hc * 4)}"></span><span class="m-gra" style="flex:${pct(d.gra * 9)}"></span>
    </div>
    <div class="leyenda-macros"><span><i class="m-prot"></i>Proteína ${pct(d.prot * 4)}%</span><span><i class="m-hc"></i>Hidratos ${pct(d.hc * 4)}%</span><span><i class="m-gra"></i>Grasas ${pct(d.gra * 9)}%</span></div>
    <div class="tabla">${[['azu', 'Azúcares'], ['sat', 'Grasas saturadas'], ['fib', 'Fibra'], ['sal', 'Sal']]
      .filter(([c]) => res.tiene[c]).map(([c, t]) => `<div><span>${t}</span><b>${num(d[c])} g</b></div>`).join('')}</div>
    ${faltan}
    <p class="nota">Cálculo aproximado con ${res.conDatos} de ${res.n} ingredientes${res.aprox ? ' (frescos con valores medios)' : ''}. Cocinar no cambia mucho las calorías, pero sí el peso.</p>
  </div>`;
}
