'use strict';

/* ===== Configuración ===== */
const PLANILLA = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSRphksM6hPN2fGxPp1vcok9Yx9xxkJH5617jlPaT2l1lGVRdhUi1LZTygAEeqFgVK-dZQD9LZuYjCV/pub?gid=1954171389&single=true&output=csv';
const WHATSAPP = '542634589323';
const CATEGORIAS = new Map([
  ['colgantes', 'Colgantes'],
  ['porta-sahumerios', 'Porta sahumerios'],
  ['cajas-para-sahumerios', 'Cajas para sahumerios'],
  ['cajas-de-te', 'Cajas de té'],
  ['cajas-con-tapa', 'Cajas con tapa'],
  ['cajas-decorativas', 'Cajas decorativas'],
  ['cajones', 'Cajones'],
  ['casas-decorativas', 'Casas decorativas'],
  ['cubos-decorativos', 'Cubos decorativos'],
  ['bandejas', 'Bandejas'],
  ['set-yerba-y-azucar', 'Set yerba y azúcar'],
  ['servilleteros', 'Servilleteros'],
  ['jarrones', 'Jarrones'],
  ['deco-hogar', 'Deco hogar'],
  ['set-de-escritorio', 'Set de escritorio'],
  ['lapiceros', 'Lapiceros'],
  ['llaveros', 'Llaveros'],
  ['infantiles', 'Infantiles'],
  ['religiosos', 'Religiosos'],
  ['navidad', 'Navidad'],
]);
const CLAVE_CARRITO = 'goodvibes-carrito';
const MAX_CANTIDAD = 99;

/* ===== Utilidades ===== */
const $ = (id) => document.getElementById(id);

function crear(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function icono(nombre) {
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG, 'svg');
  const use = document.createElementNS(SVG, 'use');
  svg.setAttribute('class', 'icono');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + nombre);
  svg.append(use);
  return svg;
}

function botonIcono(nombre, etiqueta, alTocar) {
  const b = crear('button');
  b.type = 'button';
  b.setAttribute('aria-label', etiqueta);
  b.append(icono(nombre));
  b.addEventListener('click', alTocar);
  return b;
}

const pesos = (n) => '$' + String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const normalizar = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const plural = (n) => n + (n === 1 ? ' producto' : ' productos');

/* ===== Planilla ===== */
function leerCSV(texto) {
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') { campo += '"'; i++; }
      else comillas = false;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; }
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

// Acepta 5000, "$5.000" o "5000,00". Devuelve null si no es un precio válido.
function leerPrecio(texto) {
  const limpio = texto.replace(/[$\s]/g, '').replace(/,\d{1,2}$/, '').replace(/\./g, '');
  return /^\d{1,9}$/.test(limpio) && Number(limpio) > 0 ? Number(limpio) : null;
}

// Lee promos de la nota: "$2.500 x3" o "$11.000 los 3" -> { cantidad: 3, precio: 2500 }.
// Solo vale si conviene más que comprar por unidad.
function leerPromo(nota, precioUnidad) {
  const m = /\$\s*(\d[\d.]*)\s*(?:x|los|las|por)\s*(\d{1,2})(?![\d.,]|\s*(?:x|cm))/i.exec(nota);
  if (!m) return null;
  const precio = leerPrecio(m[1]), cantidad = Number(m[2]);
  return precio !== null && cantidad > 1 && precio < cantidad * precioUnidad ? { cantidad, precio } : null;
}

function leerProductos(texto) {
  const [titulos = [], ...filas] = leerCSV(texto.replace(/^\uFEFF/, ''));
  const col = new Map(titulos.map((t, i) => [normalizar(t), i]));
  for (const c of ['categoria', 'nombre', 'carpeta', 'precio', 'visible']) {
    if (!col.has(c)) throw new Error('Falta la columna ' + c);
  }

  const segura = /^[a-z0-9-]+$/;
  const vistos = new Set();
  const lista = [];
  filas.forEach((fila, i) => {
    const dato = (c) => (fila[col.get(c)] || '').trim();
    if (normalizar(dato('visible')) !== 'si') return;

    const categoria = dato('categoria'), carpeta = dato('carpeta'), nombre = dato('nombre');
    const precio = leerPrecio(dato('precio'));
    const id = categoria + '/' + carpeta;
    let problema = '';
    if (!segura.test(categoria) || !segura.test(carpeta)) problema = 'categoría o carpeta inválida';
    else if (!nombre) problema = 'falta el nombre';
    else if (precio === null) problema = 'precio inválido';
    else if (vistos.has(id)) problema = 'carpeta repetida';
    if (problema) {
      console.warn(`Planilla, fila ${i + 2}: no se muestra (${problema}).`);
      return;
    }
    vistos.add(id);
    const fotos = Math.min(Math.max(parseInt(dato('fotos'), 10) || 1, 1), 20);
    const nota = dato('nota');
    lista.push({ id, categoria, nombre, precio, nota, promo: leerPromo(nota, precio), fotos, busqueda: normalizar(nombre) });
  });

  // Mismo orden que los filtros; las categorías nuevas quedan al final.
  for (const p of lista) {
    if (!CATEGORIAS.has(p.categoria)) {
      const n = p.categoria.replace(/-+/g, ' ').trim();
      CATEGORIAS.set(p.categoria, n.charAt(0).toUpperCase() + n.slice(1));
    }
  }
  const orden = [...CATEGORIAS.keys()];
  return lista.sort((a, b) => orden.indexOf(a.categoria) - orden.indexOf(b.categoria));
}

const rutaFoto = (p, n) => `imagenes/${p.id}/${n}.webp`;

/* ===== Carrito ===== */
let productos = [];
const porId = new Map();
const carrito = new Map(); // id -> cantidad

function cargarCarrito() {
  carrito.clear();
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_CARRITO));
    if (!Array.isArray(guardado)) return;
    for (const [id, n] of guardado) {
      if (porId.has(id) && Number.isInteger(n) && n > 0) carrito.set(id, Math.min(n, MAX_CANTIDAD));
    }
  } catch { /* sin almacenamiento o datos dañados: carrito vacío */ }
}

function guardarCarrito() {
  try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify([...carrito])); } catch { /* modo privado */ }
}

// Aplica la promo a cada grupo completo; lo que sobra va a precio de unidad.
function subtotal(p, n) {
  if (!p.promo) return n * p.precio;
  const { cantidad, precio } = p.promo;
  return Math.floor(n / cantidad) * precio + (n % cantidad) * p.precio;
}

const textoPromo = (p, n) => (p.promo && n >= p.promo.cantidad ? ` (promo x${p.promo.cantidad})` : '');

function cambiar(p, delta) {
  const n = Math.min((carrito.get(p.id) || 0) + delta, MAX_CANTIDAD);
  if (n > 0) carrito.set(p.id, n);
  else carrito.delete(p.id);
  guardarCarrito();
  pintarCarrito();
}

function selector(p) {
  const caja = crear('div', 'cantidad');
  caja.setAttribute('role', 'group');
  caja.setAttribute('aria-label', 'Cantidad de ' + p.nombre);
  const numero = crear('span', '', carrito.get(p.id));
  numero.setAttribute('aria-live', 'polite');
  caja.append(
    botonIcono('menos', 'Quitar uno de ' + p.nombre, () => cambiar(p, -1)),
    numero,
    botonIcono('mas', 'Sumar uno de ' + p.nombre, () => cambiar(p, 1)),
  );
  return caja;
}

// Botón "Agregar" que se convierte en [− cantidad +]
function pintarAccion(zona, p) {
  const n = carrito.get(p.id) || 0;
  const numero = zona.querySelector('.cantidad span');
  if (n && numero) { numero.textContent = n; return; }
  if (!n && zona.firstChild && !numero) return;

  const teniaFoco = zona.contains(document.activeElement);
  if (n) {
    zona.replaceChildren(selector(p));
  } else {
    const b = crear('button', 'boton', 'Agregar');
    b.type = 'button';
    b.setAttribute('aria-label', 'Agregar ' + p.nombre);
    b.addEventListener('click', () => cambiar(p, 1));
    zona.replaceChildren(b);
  }
  if (teniaFoco) zona.querySelector('button:last-of-type').focus({ preventScroll: true });
}

function pintarLineas() {
  const lista = $('lineas');
  // Recordar qué botón tenía el foco para devolvérselo después de redibujar.
  const lineaActiva = document.activeElement.closest('.linea');
  const foco = lineaActiva && {
    id: lineaActiva.dataset.id,
    n: [...lineaActiva.querySelectorAll('button')].indexOf(document.activeElement),
  };
  const scroll = lista.scrollTop;

  lista.replaceChildren(...[...carrito].map(([id, n]) => {
    const p = porId.get(id);
    const li = crear('li', 'linea');
    li.dataset.id = id;
    const img = crear('img');
    img.alt = '';
    img.width = img.height = 60;
    img.src = rutaFoto(p, 1);
    const texto = crear('div');
    texto.append(
      crear('p', 'linea-nombre', p.nombre),
      crear('p', 'linea-cuenta', `${n} × ${pesos(p.precio)}${textoPromo(p, n)} = ${pesos(subtotal(p, n))}`),
    );
    li.append(img, texto, selector(p));
    return li;
  }));

  lista.scrollTop = scroll;
  if (foco) {
    const li = [...lista.children].find((l) => l.dataset.id === foco.id);
    (li ? li.querySelectorAll('button')[foco.n] : $('pedido-cerrar')).focus({ preventScroll: true });
  }
}

function armarMensaje(total) {
  const lineas = [...carrito].map(([id, n]) => {
    const p = porId.get(id);
    return `• ${n} x ${p.nombre} – ${pesos(subtotal(p, n))}${textoPromo(p, n)}`;
  });
  return ['Hola Good Vibes! Quiero hacer este pedido:', ...lineas, `Total: ${pesos(total)}`].join('\n');
}

function pintarCarrito() {
  let unidades = 0, total = 0;
  for (const [id, n] of carrito) {
    unidades += n;
    total += subtotal(porId.get(id), n);
  }

  for (const [id, t] of tarjetas) pintarAccion(t.accion, porId.get(id));
  if (visor.producto) pintarAccion($('visor-accion'), visor.producto);

  $('flotante').hidden = !unidades;
  $('flotante-cant').textContent = unidades;
  $('flotante-total').textContent = pesos(total);
  $('flotante').setAttribute('aria-label', `Ver tu pedido: ${plural(unidades)}, Total ${pesos(total)}`);

  if ($('pedido').open) pintarLineas();
  $('pedido-vacio').hidden = unidades > 0;
  $('pedido-pie').hidden = !unidades;
  $('pedido-total').textContent = pesos(total);
  $('enviar').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(armarMensaje(total))}`;
}

/* ===== Ventanas (pedido y foto grande) ===== */
// Se agrega una entrada al historial para que el botón "atrás" del celular cierre la ventana.
function abrir(ventana) {
  document.documentElement.classList.add('bloqueado');
  history.pushState({ ventana: true }, '');
  ventana.showModal();
}

function prepararVentana(ventana, botonCerrar) {
  botonCerrar.addEventListener('click', () => ventana.close());
  ventana.addEventListener('close', () => {
    document.documentElement.classList.remove('bloqueado');
    if (history.state && history.state.ventana) history.back();
  });
}

/* ===== Catálogo ===== */
const tarjetas = new Map(); // id -> { el, accion }
let categoriaActual = '';

function crearTarjeta(p) {
  const el = crear('article', 'tarjeta');
  const foto = crear('button', 'foto');
  foto.type = 'button';
  foto.setAttribute('aria-label', 'Ver foto grande de ' + p.nombre);
  const img = crear('img');
  img.loading = 'lazy'; // antes de src, si no se descarga igual
  img.decoding = 'async';
  img.alt = '';
  img.addEventListener('error', () => img.replaceWith('Foto no disponible'));
  img.src = rutaFoto(p, 1);
  const lupa = crear('span', 'lupa');
  lupa.append(icono('lupa'));
  foto.append(img, lupa);
  foto.addEventListener('click', () => abrirVisor(p));

  const datos = crear('div', 'datos');
  datos.append(crear('h3', '', p.nombre), crear('p', 'precio', pesos(p.precio)));
  if (p.nota) datos.append(crear('p', 'nota', p.nota));
  const accion = crear('div', 'accion');
  datos.append(accion);
  el.append(foto, datos);
  tarjetas.set(p.id, { el, accion });
  return el;
}

function crearFiltros() {
  const usadas = new Set(productos.map((p) => p.categoria));
  const opciones = [['', 'Todos'], ...[...CATEGORIAS].filter(([c]) => usadas.has(c))];
  $('filtros').replaceChildren(...opciones.map(([clave, nombre]) => {
    const b = crear('button', 'chip', nombre);
    b.type = 'button';
    b.dataset.categoria = clave;
    b.addEventListener('click', () => elegirCategoria(clave));
    return b;
  }));
  $('filtros-izq').hidden = $('filtros-der').hidden = false;
  actualizarFlechas();
}

function elegirCategoria(clave) {
  categoriaActual = clave;
  filtrar();
  const zona = $('filtros');
  const chip = zona.querySelector('[aria-pressed="true"]');
  zona.scrollLeft += chip.getBoundingClientRect().left - zona.getBoundingClientRect().left - (zona.clientWidth - chip.offsetWidth) / 2;
}

function filtrar() {
  const buscado = normalizar($('buscar').value);
  let n = 0;
  for (const p of productos) {
    const va = (!categoriaActual || p.categoria === categoriaActual) && p.busqueda.includes(buscado);
    tarjetas.get(p.id).el.hidden = !va;
    if (va) n++;
  }
  for (const b of $('filtros').children) b.setAttribute('aria-pressed', b.dataset.categoria === categoriaActual);
  $('contador').textContent = plural(n);
  if (n) $('aviso').hidden = true;
  else {
    avisar('No encontramos productos con esa búsqueda.', 'Ver todos los productos', () => {
      $('buscar').value = '';
      elegirCategoria('');
    });
  }

  // Si ya se había bajado, volver al comienzo de los resultados.
  const inicio = $('catalogo').offsetTop - $('barra').offsetHeight;
  if (window.scrollY > inicio) window.scrollTo(0, inicio);
}

function avisar(texto, boton, alTocar) {
  $('aviso-texto').textContent = texto;
  $('aviso-boton').textContent = boton;
  $('aviso-boton').onclick = alTocar;
  $('aviso').hidden = false;
}

function actualizarFlechas() {
  const z = $('filtros');
  $('filtros-izq').disabled = z.scrollLeft < 4;
  $('filtros-der').disabled = z.scrollLeft + z.clientWidth > z.scrollWidth - 4;
}

async function cargarCatalogo() {
  $('aviso').hidden = true;
  $('contador').textContent = 'Cargando catálogo…';
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), 20000);
  try {
    const r = await fetch(PLANILLA, { cache: 'no-store', credentials: 'omit', signal: corte.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    productos = leerProductos(await r.text());
    if (!productos.length) throw new Error('La planilla no tiene productos visibles');
  } catch (e) {
    console.error('No se pudo cargar la planilla:', e);
    $('contador').textContent = '';
    avisar('No pudimos cargar el catálogo, probá de nuevo en un ratito.', 'Probar de nuevo', cargarCatalogo);
    return;
  } finally {
    clearTimeout(reloj);
  }
  for (const p of productos) porId.set(p.id, p);
  cargarCarrito();
  $('grilla').replaceChildren(...productos.map(crearTarjeta));
  crearFiltros();
  filtrar();
  pintarCarrito();
}

/* ===== Foto grande con zoom ===== */
const visor = { producto: null, foto: 1, escala: 1, x: 0, y: 0 };
const dedos = new Map(); // punteros apoyados en la foto
let gesto = null;        // inicio del deslizamiento con un dedo
let seMovio = false;
let ultimoToque = 0;

function abrirVisor(p) {
  visor.producto = p;
  $('visor-nombre').textContent = p.nombre;
  $('visor-precio').textContent = pesos(p.precio);
  $('visor-nota').textContent = p.nota;
  $('visor-accion').replaceChildren();
  pintarAccion($('visor-accion'), p);
  $('visor-ant').hidden = $('visor-sig').hidden = p.fotos < 2;
  mostrarFoto(1);
  abrir($('visor'));
}

function mostrarFoto(n) {
  const p = visor.producto;
  visor.foto = (n - 1 + p.fotos) % p.fotos + 1;
  $('visor-foto').src = rutaFoto(p, visor.foto);
  $('visor-foto').alt = p.nombre;
  $('visor-num').textContent = p.fotos > 1 ? `Foto ${visor.foto} de ${p.fotos}` : '';
  ubicar(1, 0, 0);
}

function ubicar(escala, x, y) {
  const img = $('visor-foto'), escena = $('escena');
  visor.escala = Math.min(Math.max(escala, 1), 5);
  // No dejar que la foto se vaya de la pantalla.
  const limX = Math.max(0, (img.offsetWidth * visor.escala - escena.clientWidth) / 2);
  const limY = Math.max(0, (img.offsetHeight * visor.escala - escena.clientHeight) / 2);
  visor.x = Math.min(Math.max(x, -limX), limX);
  visor.y = Math.min(Math.max(y, -limY), limY);
  img.style.transform = visor.escala === 1 ? '' : `translate(${visor.x}px, ${visor.y}px) scale(${visor.escala})`;
}

// Cambia la escala dejando quieto el punto (px, py) de la pantalla.
function escalarEn(escala, px, py) {
  const r = $('escena').getBoundingClientRect();
  const cx = px - r.left - r.width / 2, cy = py - r.top - r.height / 2;
  const nueva = Math.min(Math.max(escala, 1), 5);
  const k = nueva / visor.escala;
  ubicar(nueva, cx - (cx - visor.x) * k, cy - (cy - visor.y) * k);
}

function medir() {
  const [a, b] = [...dedos.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function prepararVisor() {
  const escena = $('escena');

  escena.addEventListener('pointerdown', (e) => {
    if (!dedos.size) {
      seMovio = false;
      gesto = { x: e.clientX, y: e.clientY };
    } else {
      seMovio = true;
      gesto = null;
    }
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    escena.setPointerCapture(e.pointerId);
  });

  escena.addEventListener('pointermove', (e) => {
    const antes = dedos.get(e.pointerId);
    if (!antes) return;
    const ahora = { x: e.clientX, y: e.clientY };
    if (dedos.size === 2) {
      const m1 = medir();
      dedos.set(e.pointerId, ahora);
      const m2 = medir();
      escalarEn(visor.escala * m2.dist / m1.dist, m1.x, m1.y);
      ubicar(visor.escala, visor.x + m2.x - m1.x, visor.y + m2.y - m1.y);
      return;
    }
    dedos.set(e.pointerId, ahora);
    if (gesto && Math.hypot(ahora.x - gesto.x, ahora.y - gesto.y) > 8) seMovio = true;
    if (visor.escala > 1) ubicar(visor.escala, visor.x + ahora.x - antes.x, visor.y + ahora.y - antes.y);
  });

  const soltar = (e) => {
    if (!dedos.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && gesto && visor.escala === 1 && visor.producto.fotos > 1) {
      const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) mostrarFoto(visor.foto + (dx < 0 ? 1 : -1));
    }
    gesto = null;
  };
  escena.addEventListener('pointerup', soltar);
  escena.addEventListener('pointercancel', soltar);

  escena.addEventListener('click', (e) => {
    if (seMovio) return;
    const r = $('visor-foto').getBoundingClientRect();
    const enFoto = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!enFoto) { $('visor').close(); return; }
    // Doble toque: acercar o alejar.
    if (e.timeStamp - ultimoToque < 350) {
      escalarEn(visor.escala > 1 ? 1 : 2.5, e.clientX, e.clientY);
      ultimoToque = 0;
    } else ultimoToque = e.timeStamp;
  });

  escena.addEventListener('wheel', (e) => {
    e.preventDefault();
    escalarEn(visor.escala * Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY);
  }, { passive: false });

  $('visor-ant').addEventListener('click', () => mostrarFoto(visor.foto - 1));
  $('visor-sig').addEventListener('click', () => mostrarFoto(visor.foto + 1));
  $('visor').addEventListener('keydown', (e) => {
    if (visor.producto.fotos < 2) return;
    if (e.key === 'ArrowLeft') mostrarFoto(visor.foto - 1);
    if (e.key === 'ArrowRight') mostrarFoto(visor.foto + 1);
  });
  $('visor').addEventListener('close', () => {
    visor.producto = null;
    dedos.clear();
    $('visor-foto').removeAttribute('src');
  });
}

/* ===== Inicio ===== */
if (history.state && history.state.ventana) history.replaceState(null, '');
window.addEventListener('popstate', () => {
  for (const v of [$('pedido'), $('visor')]) if (v.open) v.close();
});

prepararVentana($('pedido'), $('pedido-cerrar'));
prepararVentana($('visor'), $('visor-cerrar'));
prepararVisor();

$('pedido').addEventListener('click', (e) => { if (e.target === $('pedido')) $('pedido').close(); });
$('flotante').addEventListener('click', () => {
  abrir($('pedido'));
  pintarLineas();
  $('lineas').scrollTop = 0;
});
$('wa-contacto').href = 'https://wa.me/' + WHATSAPP;

$('buscar').addEventListener('input', filtrar);
$('buscar').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); }); // baja el teclado
$('filtros').addEventListener('scroll', actualizarFlechas, { passive: true });
window.addEventListener('resize', actualizarFlechas);
$('filtros-izq').addEventListener('click', () => { $('filtros').scrollLeft -= $('filtros').clientWidth * 0.8; });
$('filtros-der').addEventListener('click', () => { $('filtros').scrollLeft += $('filtros').clientWidth * 0.8; });

cargarCatalogo();
