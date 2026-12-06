// ===== La Despensa =====
// Recetas y lista se comparten con la familia a través de Supabase (ver config.js y supabase.sql).
// Si Supabase no está configurado o no hay código de familia, todo se guarda solo en este móvil.

const $ = (s, el = document) => el.querySelector(s);
const IMG = f => f ? `https://prod-mercadona.imgix.net/images/${f}?fit=crop&h=200&w=200` : '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euros = n => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const num = (n, d = 1) => n == null || isNaN(n) ? '–' : (+n).toLocaleString('es-ES', { maximumFractionDigits: d });

// ---------- Datos ----------
// El catálogo completo (catalogo.json) lo actualiza GitHub cada noche.
// Si no se puede cargar (por ejemplo, al abrir el archivo con doble clic), se usa la muestra de data.js.
let PRODUCTOS = [], POR_ID = {}, SECCIONES = [], FECHA_CATALOGO = null;
const MAX_RESULTADOS = 60;

async function cargaCatalogo() {
  let lista;
  try {
    const r = await fetch('catalogo.json', { cache: 'no-cache' });
    if (!r.ok) throw 0;
    const c = await r.json();
    FECHA_CATALOGO = c.fecha;
    lista = c.productos.map(([id, nombre, s, sub, img, precio, tam, unidad, ean, antes]) => ({
      id, nombre, seccion: c.secciones[s], sub: c.subs[sub], img, precio, tam, unidad, ean, antes }));
  } catch {
    lista = CATALOGO.map(([id, nombre, seccion, img, precio, tam, unidad, ean]) => ({
      id, nombre, seccion, sub: '', img, precio, tam, unidad, ean }));
  }
  PRODUCTOS = lista.filter(p => p.precio != null);
  PRODUCTOS.forEach(p => p.clave = normaliza(`${p.nombre} ${p.sub} ${p.seccion}`));
  POR_ID = Object.fromEntries(PRODUCTOS.map(p => [p.id, p]));
  SECCIONES = [...new Set(PRODUCTOS.map(p => p.seccion))];
}

const guarda = (k, v) => localStorage.setItem('despensa.' + k, JSON.stringify(v));
const lee = (k, def) => { try { return JSON.parse(localStorage.getItem('despensa.' + k)) ?? def; } catch { return def; } };

let yo = lee('yo', null);
let lista = lee('lista', []);
let recetas = lee('recetas', null) ?? [recetaEjemplo()];

// ---------- Nube (Supabase) ----------
// El código de familia llega con el enlace de invitación (…/#f=CODIGO) o se escribe a mano.
let familia = lee('familia', '');
{
  const m = location.hash.match(/f=([\w-]{20,})/);
  if (m) { familia = m[1]; guarda('familia', familia); history.replaceState(null, '', location.pathname); }
}
const HAY_NUBE = typeof SUPABASE_URL !== 'undefined' && !!SUPABASE_URL && !!SUPABASE_KEY;
const enNube = () => HAY_NUBE && familia.length >= 20;

class ErrorHttp extends Error {}
async function api(tabla, { metodo = 'GET', filtro = '', cuerpo } = {}) {
  const h = { apikey: SUPABASE_KEY, 'x-familia': familia, 'Content-Type': 'application/json' };
  if (SUPABASE_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SUPABASE_KEY; // claves «legacy»
  if (metodo === 'POST') h.Prefer = 'return=representation';
  const q = metodo === 'POST' ? '' : `?familia=eq.${encodeURIComponent(familia)}${filtro}`;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${tabla}${q}`,
    { method: metodo, headers: h, body: cuerpo ? JSON.stringify({ ...cuerpo, familia }) : undefined });
  if (!r.ok) throw new ErrorHttp(`${r.status} ${await r.text()}`);
  return r.status === 204 || metodo === 'PATCH' || metodo === 'DELETE' ? null : r.json();
}

// --- Cola de cambios (para cuando no hay cobertura) ---
// Cada cambio se apunta aquí y se envía en cuanto hay conexión, en el mismo orden.
// Lo nuevo lleva un id provisional negativo hasta que la nube le da su id real.
let cola = lee('cola', []);
let mapaIds = lee('mapa-ids', {});
let cambiosLocales = 0;
const idProvisional = () => -(Date.now() * 1000 + Math.floor(Math.random() * 1000));
const idReal = id => id < 0 ? mapaIds[id] : id;

function enviaCambio(op) {
  if (!enNube()) return;
  cambiosLocales++;
  cola.push(op); guarda('cola', cola);
  procesaCola();
}
let procesando = null;
const procesaCola = () => procesando ??= vaciaCola().finally(() => { procesando = null; pintaEstado(); });

async function vaciaCola() {
  while (cola.length) {
    try { await ejecuta(cola[0]); }
    catch (e) {
      if (!(e instanceof ErrorHttp)) { ultimaSync = false; return; } // sin conexión: se reintenta más tarde
      console.warn(e); avisa('Un cambio no se ha podido guardar');
    }
    cola.shift(); guarda('cola', cola);
  }
  mapaIds = {}; guarda('mapa-ids', mapaIds);
}

async function ejecuta(op) {
  if (op.tipo === 'nuevo') {
    const [fila] = await api(op.tabla, { metodo: 'POST', cuerpo: op.cuerpo });
    mapaIds[op.tmp] = fila.id; guarda('mapa-ids', mapaIds);
    const arr = op.tabla === 'lista' ? lista : recetas;
    const obj = arr.find(x => x.id === op.tmp);
    if (obj) { obj.id = fila.id; guarda(op.tabla, arr); op.tabla === 'lista' ? pintaLista() : pintaRecetas(); }
    return;
  }
  const ids = op.ids.map(idReal).filter(Boolean);
  if (!ids.length) return;
  const filtro = `&id=in.(${ids.join(',')})`;
  await api(op.tabla, op.tipo === 'cambio' ? { metodo: 'PATCH', filtro, cuerpo: op.cuerpo } : { metodo: 'DELETE', filtro });
}

let ultimaSync = null;
async function sincroniza() {
  if (!enNube()) return pintaEstado();
  await procesaCola();
  if (cola.length) return pintaEstado();            // sigue sin conexión
  const antes = cambiosLocales;
  try {
    const [l, r] = await Promise.all([
      api('lista', { filtro: '&order=creada.desc' }),
      api('recetas', { filtro: '&order=creada.desc' })
    ]);
    ultimaSync = new Date();
    if (cambiosLocales === antes && !cola.length) {  // si mientras tanto has tocado algo, se espera a la próxima
      lista = l; recetas = r;
      guarda('lista', lista); guarda('recetas', recetas);
      pintaLista(); pintaRecetas();
    }
  } catch (e) { console.warn(e); ultimaSync = false; }
  pintaEstado();
}
function pintaEstado() {
  const t = !HAY_NUBE || !familia ? 'Guardado solo en este móvil'
    : cola.length ? `⏳ Sin cobertura: ${cola.length} cambio${cola.length > 1 ? 's' : ''} se enviará${cola.length > 1 ? 'n' : ''} al volver la conexión`
    : ultimaSync === false ? '⚠︎ Sin conexión: mostrando lo último guardado'
    : '✓ Compartido con la familia';
  document.querySelectorAll('.estado-nube').forEach(p => p.textContent = t);
}
window.addEventListener('online', () => sincroniza());

function normaliza(t) {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// ---------- Buscador ----------
// Cada palabra buscada tiene que aparecer en el producto. Se aceptan plurales: «macarrones» encuentra «macarrón».
function variantes(palabra) {
  const v = [palabra];
  if (palabra.length > 4 && palabra.endsWith('ces')) v.push(palabra.slice(0, -3) + 'z');
  if (palabra.length > 4 && palabra.endsWith('es')) v.push(palabra.slice(0, -2));
  if (palabra.length > 3 && palabra.endsWith('s')) v.push(palabra.slice(0, -1));
  return v;
}
function buscar(texto, seccion) {
  const palabras = normaliza(texto).split(/\s+/).filter(Boolean);
  let r = PRODUCTOS.filter(p =>
    (!seccion || p.seccion === seccion) &&
    palabras.every(w => variantes(w).some(v => p.clave.includes(v))));
  // Primero los que tienen lo buscado en el nombre (mejor si es al principio), luego por sección
  if (palabras[0]) {
    const nota = p => {
      const n = normaliza(p.nombre);
      return palabras.reduce((s, w) => s + (variantes(w).some(v => n.startsWith(v)) ? 3
        : variantes(w).some(v => n.includes(v)) ? 1 : 0), 0);
    };
    r = r.map(p => [nota(p), p]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  }
  return r;
}

let seccionActiva = null;
function pintaChips() {
  $('#chips').innerHTML = SECCIONES.map(s =>
    `<button class="chip ${s === seccionActiva ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('');
}
$('#chips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  seccionActiva = seccionActiva === b.dataset.s ? null : b.dataset.s;
  mostrando = MAX_RESULTADOS;
  pintaChips(); pintaResultados();
});

function filaProducto(p) {
  const ref = p.unidad === 'ud' ? `${p.tam} uds` : `${num(p.tam, 3)} ${p.unidad}`;
  const porUnidad = p.unidad === 'ud' ? '' : ` · ${euros(p.precio / p.tam)}/${p.unidad}`;
  return `<li class="producto" data-id="${p.id}">
    <img src="${IMG(p.img)}" alt="" loading="lazy">
    <div class="txt"><div class="nom">${esc(p.nombre)}</div><div class="det">${ref}${porUnidad}</div></div>
    <div class="precio">${p.antes ? `<s class="antes">${euros(p.antes)}</s>` : ''}${euros(p.precio)}</div></li>`;
}

let mostrando = MAX_RESULTADOS;

function pintaResultados() {
  const q = $('#q').value.trim();
  if (!q && !seccionActiva) {
    $('#info-res').textContent = '';
    $('#resultados').innerHTML = `<li class="vacio"><b>¿Qué necesitas?</b>Escribe o dicta un producto, o toca una sección.</li>`;
    return;
  }
  const r = buscar(q, seccionActiva);
  $('#info-res').textContent = r.length ? `${r.length} producto${r.length > 1 ? 's' : ''}` : '';
  $('#resultados').innerHTML = r.length
    ? r.slice(0, mostrando).map(filaProducto).join('') +
      (r.length > mostrando ? `<li><button class="enlace" id="ver-mas">Ver más (${r.length - mostrando})</button></li>` : '')
    : `<li class="vacio"><b>No encuentro «${esc(q)}»</b>Prueba con otra palabra o una más general.</li>`;
}
$('#resultados').addEventListener('click', e => {
  if (e.target.id === 'ver-mas') { mostrando += MAX_RESULTADOS; pintaResultados(); }
});
$('#q').addEventListener('input', () => {
  mostrando = MAX_RESULTADOS;
  // Al escribir se busca en todo el catálogo, no solo en la sección marcada
  if ($('#q').value.trim() && seccionActiva) { seccionActiva = null; pintaChips(); }
  pintaResultados();
});
$('#resultados').addEventListener('click', e => {
  const li = e.target.closest('.producto'); if (li) abreProducto(li.dataset.id);
});

// Búsqueda por voz (si el navegador la permite; en iPhone también vale el micrófono del teclado)
const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Reconocimiento) {
  const mic = $('#mic'); mic.hidden = false;
  mic.addEventListener('click', () => {
    const rec = new Reconocimiento();
    rec.lang = 'es-ES'; rec.interimResults = false;
    mic.classList.add('escuchando');
    rec.onresult = ev => { $('#q').value = ev.results[0][0].transcript.replace(/\.$/, ''); pintaResultados(); };
    rec.onend = () => mic.classList.remove('escuchando');
    rec.onerror = () => { mic.classList.remove('escuchando'); avisa('No te he oído bien, prueba otra vez'); };
    rec.start();
  });
}

// ---------- Ficha de producto ----------
async function abreProducto(id) {
  const p = POR_ID[id];
  abreHoja(`<div class="ficha">
    <img class="ficha-img" src="${IMG(p.img)}" alt="">
    <h2>${esc(p.nombre)}</h2>
    <p class="sub">${euros(p.precio)} · ${p.unidad === 'ud' ? p.tam + ' uds' : num(p.tam, 3) + ' ' + p.unidad}</p>
    <div id="nutri"><p class="cargando">Buscando información nutricional…</p></div>
    <button class="boton-grande" id="a-lista">Añadir a la lista</button>
  </div>`);
  $('#a-lista').onclick = () => { anadeALista(p.nombre, p.id); cierraHoja(); };
  $('#nutri').innerHTML = pintaNutricion(await nutricion(p));
}

// La información nutricional viene de Open Food Facts (base de datos abierta) usando el código de barras.
async function nutricion(p) {
  if (NUTRI_FRESCOS[p.id]) {
    const [kcal, prot, hc, azu, gra, fib] = NUTRI_FRESCOS[p.id];
    return { kcal, prot, hc, azu, gra, fib, fuente: 'aprox' };
  }
  if (!p.ean) return null;
  const cache = lee('off.' + p.ean, undefined);
  if (cache !== undefined) return cache;
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${p.ean}.json?fields=nutriments,nutriscore_grade`);
    const j = await r.json();
    const n = j.product?.nutriments;
    const datos = n && n['energy-kcal_100g'] != null ? {
      kcal: n['energy-kcal_100g'], prot: n.proteins_100g, hc: n.carbohydrates_100g, azu: n.sugars_100g,
      gra: n.fat_100g, sat: n['saturated-fat_100g'], fib: n.fiber_100g, sal: n.salt_100g,
      ns: /^[a-e]$/.test(j.product.nutriscore_grade || '') ? j.product.nutriscore_grade : null, fuente: 'off'
    } : null;
    guarda('off.' + p.ean, datos);
    return datos;
  } catch {
    return { error: true };
  }
}

function pintaNutricion(d) {
  if (!d) return `<p class="nota">Todavía no hay información nutricional de este producto en la base de datos abierta.</p>`;
  if (d.error) return `<p class="nota">No se ha podido conectar. Revisa la conexión a internet.</p>`;
  const fila = (n, v, u = 'g', ind) => v == null ? '' : `<div class="${ind ? 'ind' : ''}"><span>${n}</span><b>${num(v)} ${u}</b></div>`;
  return `<div class="nutri-titulo"><h3>Por cada 100 g</h3><span>${d.fuente === 'aprox' ? 'valores medios aprox.' : ''}</span></div>
    <div class="destacados">
      <div class="dato kcal"><div class="v">${num(d.kcal, 0)}</div><div class="u">kcal</div></div>
      <div class="dato"><div class="v">${num(d.prot)}</div><div class="u">proteína</div></div>
      <div class="dato"><div class="v">${num(d.hc)}</div><div class="u">hidratos</div></div>
      <div class="dato"><div class="v">${num(d.gra)}</div><div class="u">grasas</div></div>
    </div>
    <div class="tabla">
      ${fila('Hidratos de carbono', d.hc)}${fila('de los cuales azúcares', d.azu, 'g', true)}
      ${fila('Grasas', d.gra)}${fila('de las cuales saturadas', d.sat, 'g', true)}
      ${fila('Fibra', d.fib)}${fila('Proteínas', d.prot)}${fila('Sal', d.sal)}
    </div>
    ${d.ns ? `<div class="nutriscore"><span class="ns ns-${d.ns}">${d.ns}</span> Nutri-Score</div>` : ''}
    <p class="nota">${d.fuente === 'off' ? 'Fuente: Open Food Facts. Comprueba la etiqueta si es importante (alergias, dietas).' : 'Fruta y verdura fresca: valores medios orientativos.'}</p>`;
}

// ---------- Lista de la compra ----------
// Orden aproximado de un recorrido por el súper (cada tienda varía un poco)
const PASILLOS = ['Fruta y verdura', 'Panadería y pastelería', 'Carne', 'Marisco y pescado', 'Charcutería y quesos',
  'Huevos, leche y mantequilla', 'Postres y yogures', 'Pizzas y platos preparados', 'Aceite, especias y salsas',
  'Arroz, legumbres y pasta', 'Conservas, caldos y cremas', 'Cereales y galletas', 'Cacao, café e infusiones',
  'Azúcar, caramelos y chocolate', 'Aperitivos', 'Zumos', 'Agua y refrescos', 'Bodega', 'Congelados', 'Bebé',
  'Mascotas', 'Limpieza y hogar', 'Cuidado del cabello', 'Cuidado facial y corporal', 'Maquillaje',
  'Fitoterapia y parafarmacia'];
// Palabras muy habituales que se escriben a mano, con su sección directa
const SECCION_COMUN = {
  'Fruta y verdura': 'fruta verdura tomate lechuga cebolla patata ajo pimiento zanahoria calabacin berenjena pepino platano manzana pera naranja mandarina limon uva fresa melon sandia kiwi aguacate pina espinaca brocoli champinon seta perejil',
  'Panadería y pastelería': 'pan barra baguette pistola bolleria croissant magdalena harina levadura tarta',
  'Carne': 'carne pollo pechuga muslo ternera cerdo lomo filete hamburguesa salchicha picada chuleta costilla pavo cordero conejo',
  'Marisco y pescado': 'pescado merluza salmon bacalao gamba langostino calamar sepia mejillon dorada lubina boqueron',
  'Charcutería y quesos': 'queso jamon york chorizo fuet salchichon pavo mortadela',
  'Huevos, leche y mantequilla': 'huevo leche mantequilla margarina',
  'Postres y yogures': 'yogur natillas flan kefir postre',
  'Agua y refrescos': 'agua refresco cocacola cola fanta',
  'Limpieza y hogar': 'papel servilleta lejia detergente suavizante fregasuelos estropajo bayeta bolsa basura lavavajillas friegaplatos',
  'Cuidado facial y corporal': 'gel desodorante dientes cepillo compresa crema',
  'Cuidado del cabello': 'champu acondicionador mascarilla',
  'Aceite, especias y salsas': 'aceite vinagre sal pimienta especias oregano mayonesa ketchup mostaza',
  'Mascotas': 'pienso arena',
};
const DICC = {};
for (const [sec, palabras] of Object.entries(SECCION_COMUN)) for (const w of palabras.split(' ')) DICC[w] = sec;

const cacheSeccion = {};
function seccionDe(i) {
  const p = POR_ID[i.pid]; if (p) return p.seccion;
  const k = normaliza(i.texto);
  return cacheSeccion[k] ??= adivinaSeccion(k);
}
function adivinaSeccion(texto) {
  const palabras = texto.split(/\s+/).filter(Boolean);
  for (const w of palabras) for (const v of variantes(w)) if (DICC[v]) return DICC[v];
  // Si no, se mira en qué sección hay más productos con palabras que EMPIECEN igual
  // (así «pan» no se confunde con «pañales»)
  const empieza = (p, w) => variantes(w).some(v => new RegExp('(^|\\s)' + v).test(normaliza(p.nombre)));
  const votos = {};
  PRODUCTOS.filter(p => palabras.every(w => empieza(p, w))).slice(0, 40)
    .forEach(p => votos[p.seccion] = (votos[p.seccion] || 0) + 1);
  return Object.entries(votos).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Otros';
}
const posPasillo = s => { const n = PASILLOS.indexOf(s); return n < 0 ? 99 : n; };
const cant = i => i.cantidad || 1;

function anadeALista(texto, pid, silencioso) {
  const ya = lista.find(i => !i.hecho && (pid ? i.pid === pid : !i.pid && normaliza(i.texto) === normaliza(texto)));
  if (ya) {
    cambiaCantidad(ya, cant(ya) + 1);
    if (!silencioso) avisa(`Ya estaba: ahora hay ${cant(ya)}`);
    return;
  }
  const nuevo = { id: idProvisional(), texto, pid, de: yo, hecho: false, cantidad: 1 };
  lista.unshift(nuevo);
  guarda('lista', lista); pintaLista();
  if (!silencioso) avisa('Añadido a la lista ✓');
  enviaCambio({ tipo: 'nuevo', tabla: 'lista', tmp: nuevo.id, cuerpo: { texto, pid, de: yo, hecho: false } });
}
function cambiaCantidad(i, n) {
  if (n < 1) return quitaDeLista([i.id]);
  i.cantidad = n; guarda('lista', lista); pintaLista();
  enviaCambio({ tipo: 'cambio', tabla: 'lista', ids: [i.id], cuerpo: { cantidad: n } });
}
function quitaDeLista(ids) {
  lista = lista.filter(x => !ids.includes(x.id)); guarda('lista', lista); pintaLista();
  enviaCambio({ tipo: 'borrar', tabla: 'lista', ids });
}

function filaItem(i) {
  const p = POR_ID[i.pid], n = cant(i);
  const precio = p ? `<span class="item-precio">${euros(p.precio * n)}</span>` : '';
  const papelera = `<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`;
  return `<li class="item ${i.hecho ? 'hecho' : ''}" data-id="${i.id}">
    <button class="check" data-acc="marcar" aria-label="Marcar">${i.hecho ? '✓' : ''}</button>
    ${p ? `<img src="${IMG(p.img)}" alt="">` : ''}
    <span class="item-txt">${n > 1 && i.hecho ? `${n}× ` : ''}${esc(i.texto)}
      <span class="item-de">${[i.de ? `lo pidió ${esc(i.de)}` : '', precio].filter(Boolean).join(' · ')}</span></span>
    ${i.hecho ? '' : `<div class="stepper">
      <button data-acc="menos" aria-label="${n > 1 ? 'Uno menos' : 'Quitar'}">${n > 1 ? '−' : papelera}</button>
      <span>${n}</span><button data-acc="mas" aria-label="Uno más">+</button></div>`}
  </li>`;
}

function pintaLista() {
  const pend = lista.filter(i => !i.hecho), hechos = lista.filter(i => i.hecho);
  $('#badge').hidden = !pend.length; $('#badge').textContent = pend.length;
  $('#borrar-hechos').hidden = !hechos.length;

  // Agrupar lo pendiente por pasillo
  const grupos = {};
  for (const i of pend) (grupos[seccionDe(i)] ??= []).push(i);
  const secciones = Object.keys(grupos).sort((a, b) => posPasillo(a) - posPasillo(b));
  $('#items').innerHTML =
    secciones.map(s => `<li class="pasillo">${esc(s)}</li>` + grupos[s].map(filaItem).join('')).join('') +
    (hechos.length ? `<li class="pasillo">En el carro (${hechos.length})</li>` + hechos.map(filaItem).join('') : '');

  // Total aproximado de lo que falta por coger
  const conPrecio = pend.filter(i => POR_ID[i.pid]);
  const total = conPrecio.reduce((s, i) => s + POR_ID[i.pid].precio * cant(i), 0);
  const sinPrecio = pend.length - conPrecio.length;
  $('#total').hidden = !conPrecio.length;
  $('#total').innerHTML = `<span>Total aproximado</span><b>${euros(total)}</b>` +
    (sinPrecio ? `<small>sin contar ${sinPrecio} cosa${sinPrecio > 1 ? 's' : ''} escrita${sinPrecio > 1 ? 's' : ''} a mano</small>` : '');
}
$('#items').addEventListener('click', e => {
  const b = e.target.closest('[data-acc]'); if (!b) return;
  const id = +b.closest('.item').dataset.id;
  const i = lista.find(x => x.id === id); if (!i) return;
  if (b.dataset.acc === 'marcar') {
    i.hecho = !i.hecho; guarda('lista', lista); pintaLista();
    enviaCambio({ tipo: 'cambio', tabla: 'lista', ids: [id], cuerpo: { hecho: i.hecho } });
  }
  if (b.dataset.acc === 'mas') cambiaCantidad(i, cant(i) + 1);
  if (b.dataset.acc === 'menos') cambiaCantidad(i, cant(i) - 1);
});
$('#form-lista').addEventListener('submit', e => {
  e.preventDefault();
  const t = $('#nuevo-item').value.trim(); if (!t) return;
  anadeALista(t, null); $('#nuevo-item').value = '';
});
$('#borrar-hechos').onclick = () => quitaDeLista(lista.filter(i => i.hecho).map(i => i.id));

// ---------- Recetas ----------
function recetaEjemplo() {
  return {
    id: 1, titulo: 'Macarrones con tomate y atún', autor: 'Ejemplo', raciones: 4,
    ingredientes: [
      { texto: 'Macarrón Hacendado', pid: '6326', cant: '400 g' },
      { texto: 'Tomate frito Hacendado', pid: '17108', cant: '1 bote' },
      { texto: 'Atún claro en aceite de oliva Hacendado (lata)', pid: '18071', cant: '2 latas' },
      { texto: 'Queso curado mezcla Hacendado', pid: '50965', cant: 'al gusto' }
    ],
    pasos: ['Cuece los macarrones en agua con sal el tiempo que diga el paquete.',
      'Escúrrelos y mézclalos con el tomate frito y el atún escurrido.',
      'Sirve con queso rallado por encima.']
  };
}
function pintaRecetas() {
  $('#lista-recetas').innerHTML = recetas.length ? recetas.map(r => `<li class="receta" data-id="${r.id}">
      <h3>${esc(r.titulo)}</h3><p>De ${esc(r.autor)} · ${r.ingredientes.length} ingredientes</p></li>`).join('')
    : `<li class="vacio"><b>Aún no hay recetas</b>Guarda la primera receta de la familia.</li>`;
}
$('#lista-recetas').addEventListener('click', e => {
  const li = e.target.closest('.receta'); if (li) abreReceta(+li.dataset.id);
});
function abreReceta(id) {
  const r = recetas.find(x => x.id === id);
  abreHoja(`<div class="receta-vista">
    <h2>${esc(r.titulo)}</h2><p class="autor">De ${esc(r.autor)}${r.raciones ? ` · ${r.raciones} raciones` : ''}</p>
    <h3>Ingredientes</h3>
    <ul class="ingr">${r.ingredientes.map(i => {
      const p = POR_ID[i.pid];
      return `<li ${p ? `data-id="${p.id}" style="cursor:pointer"` : ''}>${p ? `<img src="${IMG(p.img)}" alt="">` : ''}<span>${esc(i.texto)}</span><span class="cant">${esc(i.cant || '')}</span></li>`;
    }).join('')}</ul>
    <button class="boton-grande" id="todo-lista">Añadir ingredientes a la lista</button>
    ${r.pasos.length ? `<h3>Cómo se hace</h3><ol class="pasos">${r.pasos.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${r.autor === yo || r.autor === 'Ejemplo' ? `<button class="enlace" id="borrar-receta">Borrar receta</button>` : ''}
  </div>`);
  $('#todo-lista').onclick = () => { r.ingredientes.forEach(i => anadeALista(i.texto, i.pid, true)); cierraHoja(); avisa('Ingredientes añadidos ✓'); };
  $('.ingr').onclick = e => { const li = e.target.closest('[data-id]'); if (li) abreProducto(li.dataset.id); };
  const b = $('#borrar-receta');
  if (b) b.onclick = () => {
    if (!confirm('¿Borrar esta receta?')) return;
    recetas = recetas.filter(x => x.id !== id); guarda('recetas', recetas); pintaRecetas(); cierraHoja();
    enviaCambio({ tipo: 'borrar', tabla: 'recetas', ids: [id] });
  };
}

$('#nueva-receta').onclick = () => {
  const ingr = [];
  abreHoja(`<form class="form" id="f-receta">
    <h2 style="margin:8px 0 0">Nueva receta</h2>
    <label>Nombre del plato</label><input id="r-titulo" required placeholder="Lasaña de la abuela">
    <label>Raciones</label><input id="r-rac" type="number" min="1" value="4" inputmode="numeric">
    <label>Ingredientes</label>
    <ul class="ingr ingr-form" id="r-ingr"></ul>
    <input id="r-busca" placeholder="Busca un producto o escribe uno…" autocomplete="off">
    <ul class="sugerencias" id="r-sug"></ul>
    <label>Pasos (uno por línea)</label><textarea id="r-pasos" placeholder="Precalienta el horno a 180 ºC…"></textarea>
    <button class="boton-grande">Guardar receta</button>
  </form>`);
  const pinta = () => $('#r-ingr').innerHTML = ingr.map((i, n) =>
    `<li>${POR_ID[i.pid] ? `<img src="${IMG(POR_ID[i.pid].img)}" alt="">` : ''}<span style="flex:1">${esc(i.texto)}</span>
     <input data-n="${n}" placeholder="cantidad" value="${esc(i.cant)}"><button type="button" class="quitar" data-q="${n}">×</button></li>`).join('');
  $('#r-ingr').oninput = e => { if (e.target.dataset.n) ingr[e.target.dataset.n].cant = e.target.value; };
  $('#r-ingr').onclick = e => { if (e.target.dataset.q) { ingr.splice(+e.target.dataset.q, 1); pinta(); } };
  $('#r-busca').oninput = e => {
    const t = e.target.value.trim();
    $('#r-sug').innerHTML = !t ? '' : buscar(t).slice(0, 5).map(p =>
      `<li data-id="${p.id}"><img src="${IMG(p.img)}" alt="">${esc(p.nombre)}</li>`).join('') +
      `<li class="libre" data-libre="1">Usar «${esc(t)}» tal cual</li>`;
  };
  $('#r-sug').onclick = e => {
    const li = e.target.closest('li'); if (!li) return;
    const p = POR_ID[li.dataset.id];
    ingr.push({ texto: p ? p.nombre : $('#r-busca').value.trim(), pid: p?.id || null, cant: '' });
    $('#r-busca').value = ''; $('#r-sug').innerHTML = ''; pinta();
  };
  $('#f-receta').onsubmit = e => {
    e.preventDefault();
    if (!ingr.length) { avisa('Añade al menos un ingrediente'); return; }
    const datos = { titulo: $('#r-titulo').value.trim(), autor: yo || 'Alguien',
      raciones: +$('#r-rac').value || null, ingredientes: ingr,
      pasos: $('#r-pasos').value.split('\n').map(s => s.trim()).filter(Boolean) };
    const nueva = { id: idProvisional(), ...datos };
    recetas.unshift(nueva);
    guarda('recetas', recetas); pintaRecetas(); cierraHoja(); avisa('Receta guardada ✓');
    enviaCambio({ tipo: 'nuevo', tabla: 'recetas', tmp: nueva.id, cuerpo: datos });
  };
};

// ---------- ¿Quién eres? ----------
const FAMILIA = ['Mamá', 'Papá', 'Marcos', 'David'];
function eligeQuien() {
  const pideCodigo = HAY_NUBE && !familia;
  abreHoja(`<h2 style="margin:8px 0 0">¿Quién eres?</h2>
    <p class="nota">Así la familia sabe quién ha pedido cada cosa o ha subido cada receta.</p>
    ${pideCodigo ? `<div class="form"><label>Código de familia</label>
      <input id="codigo" placeholder="Te lo pasa Marcos" autocomplete="off" autocapitalize="off" spellcheck="false"></div>` : ''}
    <div class="personas">${FAMILIA.map(n => `<button data-n="${n}">${n}</button>`).join('')}</div>
    ${HAY_NUBE && familia ? `<button class="enlace" id="olvidar">Cambiar código de familia</button>` : ''}`, !!yo && !pideCodigo);
  $('.personas').onclick = e => {
    const n = e.target.dataset.n; if (!n) return;
    if (pideCodigo) {
      const c = $('#codigo').value.trim();
      if (c && c.length < 20) { avisa('Ese código no parece correcto'); return; }
      if (c) { familia = c; guarda('familia', familia); }
    }
    yo = n; guarda('yo', yo); $('#quien').textContent = yo; cierraHoja();
    sincroniza();
  };
  const o = $('#olvidar');
  if (o) o.onclick = () => { familia = ''; guarda('familia', ''); eligeQuien(); pintaEstado(); };
}
$('#quien').onclick = eligeQuien;

// ---------- Pestañas, hoja y avisos ----------
const TITULOS = { buscar: 'Buscar', recetas: 'Recetas', lista: 'Lista de la compra' };
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('activa', x === b));
  document.querySelectorAll('.vista').forEach(v => v.classList.toggle('activa', v.id === 'v-' + b.dataset.v));
  $('#titulo').textContent = TITULOS[b.dataset.v];
  window.scrollTo(0, 0);
});

function abreHoja(html, cerrable = true) {
  $('#hoja-contenido').innerHTML = html;
  $('#hoja').hidden = $('#velo').hidden = false;
  $('#cerrar-hoja').hidden = !cerrable;
  $('#velo').onclick = cerrable ? cierraHoja : null;
  $('#hoja').scrollTop = 0;
}
function cierraHoja() { $('#hoja').hidden = $('#velo').hidden = true; }
$('#cerrar-hoja').onclick = cierraHoja;

let tAviso;
function avisa(t) {
  const a = $('#aviso'); a.textContent = t; a.hidden = false;
  clearTimeout(tAviso); tAviso = setTimeout(() => a.hidden = true, 1800);
}

// ---------- Arranque ----------
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.style.display = 'none'; }, true);
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const habiaVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js');
  // Cuando se instala una versión nueva del service worker, se recarga una vez para estrenarla
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (habiaVersion && !recargando) { recargando = true; location.reload(); }
  });
}

// ---------- Actualizaciones ----------
// En el iPhone, la app de la pantalla de inicio no se recarga al volver a ella: se «despierta».
// Por eso, cada vez que vuelves a la app se comprueba si hay versión nueva de la app o del catálogo.
const firmas = {};
async function firma(archivo) {
  try {
    const r = await fetch(archivo, { method: 'HEAD', cache: 'no-cache' });
    return r.ok ? (r.headers.get('last-modified') || r.headers.get('etag')) : null;
  } catch { return null; }
}
async function compruebaNovedades() {
  navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
  for (const f of ['index.html', 'app.js', 'styles.css', 'config.js', 'catalogo.json']) {
    const nueva = await firma(f);
    if (!nueva) return;                       // sin conexión: ya se mirará luego
    if (firmas[f] && firmas[f] !== nueva) {
      if (f === 'catalogo.json') { await cargaCatalogo(); pintaChips(); pintaResultados(); pintaLista(); }
      else if ($('#hoja').hidden) { location.reload(); return; }
      else continue;                          // estás escribiendo algo: se recargará la próxima vez
    }
    firmas[f] = nueva;
  }
}
$('#quien').textContent = yo || '¿Quién?';
if (!yo || (HAY_NUBE && !familia)) eligeQuien();
cargaCatalogo().then(() => {
  pintaChips(); pintaResultados(); pintaLista(); pintaRecetas(); pintaEstado();
  sincroniza(); compruebaNovedades();
});
// Mantener al día lo que cambian los demás: al volver a la app y cada 15 s mientras está abierta
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { sincroniza(); compruebaNovedades(); }
});
addEventListener('pageshow', e => { if (e.persisted) compruebaNovedades(); });
setInterval(() => { if (document.visibilityState === 'visible') sincroniza(); }, 15000);
