/* =====================================================================
   adviento.js — Pestaña "🎄 Adviento": calendario de adviento.
   El contenido (notas y premios de cada día) está en
   public/contenido/adviento.js y se edita desde GitHub.

   - Cada regalito se abre solo a partir de su fecha.
   - La fecha se toma del servidor (cabecera Date de Vercel), así que
     adelantar la hora del celular no abre puertas antes de tiempo.
     Sin internet se usa la hora del dispositivo.
   - Con el código de seguridad (modo novia) se pueden ver todas las
     puertas en vista previa, sin abrirlas ni entregar premios.
   ===================================================================== */

import { store } from './store.js';
import { security } from './security.js';
import { registrar } from './registro.js';

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const DAYS = 24;
const LAST_OPEN_DAY = 31; // hasta qué día de diciembre se pueden abrir puertas atrasadas

/* ---------- reloj confiable ---------- */
let clockOffset = 0; // ms que hay que sumarle a Date.now() para tener la hora del servidor
async function syncClock() {
  try {
    const t0 = Date.now();
    const res = await fetch(`${import.meta.env.BASE_URL}?hora=${t0}`, { method: 'HEAD', cache: 'no-store' });
    const header = res.headers.get('date');
    const server = header ? Date.parse(header) : NaN;
    if (!Number.isNaN(server)) {
      const t1 = Date.now();
      // La cabecera tiene precisión de segundos: solo se corrige si la diferencia es notable.
      const offset = server - (t0 + t1) / 2;
      clockOffset = Math.abs(offset) > 90 * 1000 ? offset : 0;
    }
  } catch { /* sin internet: hora del dispositivo */ }
}
const now = () => new Date(Date.now() + clockOffset);

/* ---------- contenido ---------- */
async function loadContent() {
  try {
    const url = `${import.meta.env.BASE_URL}contenido/adviento.js?v=${Date.now()}`;
    const mod = await import(/* @vite-ignore */ url);
    const cfg = mod.ADVIENTO || {};
    const year = Number(cfg.anio) || new Date().getFullYear();
    const byDay = new Map();
    for (const d of Array.isArray(cfg.dias) ? cfg.dias : []) {
      const n = Number(d?.dia);
      if (Number.isInteger(n) && n >= 1 && n <= DAYS && !byDay.has(n)) byDay.set(n, d);
    }
    return { year, byDay, error: null };
  } catch (err) {
    console.error('[adviento] public/contenido/adviento.js', err);
    return { year: new Date().getFullYear(), byDay: new Map(), error: 'No se pudo leer public/contenido/adviento.js. Revisa que no falte una coma o una comilla.' };
  }
}

/* ---------- estado de cada día ---------- */
const keyOf = (year, day) => `${year}-${day}`;

/** 'locked' | 'today' | 'late' | 'opened' | 'expired' */
function dayState(year, day) {
  if (store.adventOpened(keyOf(year, day))) return 'opened';
  const d = now();
  const y = d.getFullYear(), m = d.getMonth(), today = d.getDate();
  if (y < year || (y === year && m < 11) || (y === year && m === 11 && today < day)) return 'locked';
  if (y === year && m === 11 && today === day) return 'today';
  if (y === year && m === 11 && today <= LAST_OPEN_DAY) return 'late';
  return 'expired';
}

function daysToChristmas(year) {
  const d = now(); d.setHours(0, 0, 0, 0);
  return Math.round((new Date(year, 11, 25) - d) / 86400000);
}

/** La pestaña se ve todo diciembre del año configurado (y en modo novia, siempre). */
function inSeason(year) {
  const d = now();
  return d.getFullYear() === year && d.getMonth() === 11;
}

/* =====================================================================
   Árbol de esferas (días 1-20) y regalos bajo el árbol (días 21-24).
   Al deslizar, las esferas y los regalos aparecen con animación.
   ===================================================================== */

/* ---------- regalitos en pixel art (SVG en una cuadrícula de 32×32) ----------
   Cada regalo combina un papel, un listón, un estampado y una forma.
   Para cambiar colores, edita GIFT_STYLES. */
const INK = '#1b1b26';
const GIFT_STYLES = [
  // papel, sombra del papel, estampado, listón, sombra del listón, motivo
  { paper: '#2f6fed', shade: '#1f4fb8', print: '#7fb2ff', ribbon: '#ff7eb6', ribbonDark: '#c2457f', motif: 'heart' },  // azul con corazones
  { paper: '#ff7eb6', shade: '#d4568f', print: '#ffd6e8', ribbon: '#7fb2ff', ribbonDark: '#2f6fed', motif: 'star' },   // rosa con destellos
  { paper: '#a8754f', shade: '#6f4e37', print: '#d9b48c', ribbon: '#d1495b', ribbonDark: '#8e2433', motif: 'flake' },  // kraft con copos
  { paper: '#1c2f57', shade: '#101b36', print: '#e9b949', ribbon: '#e9b949', ribbonDark: '#a87a1c', motif: 'star' },   // galaxia con estrellas
  { paper: '#f6ecdc', shade: '#d8c3a5', print: '#d1495b', ribbon: '#3fa34d', ribbonDark: '#24692e', motif: 'stripe' }, // bastón de caramelo
  { paper: '#9cc8ff', shade: '#5f97de', print: '#ffffff', ribbon: '#ffffff', ribbonDark: '#b9cdee', motif: 'flake' },  // azul cielo con nieve
  { paper: '#ffd6e8', shade: '#f0a3c6', print: '#ff7eb6', ribbon: '#c2457f', ribbonDark: '#7d2550', motif: 'heart' },  // rosa pálido con corazones
  { paper: '#6f4e37', shade: '#4a3222', print: '#ff7eb6', ribbon: '#7fb2ff', ribbonDark: '#2f6fed', motif: 'heart' },  // café con corazones rosas
];
// Formas: caja cuadrada, alta y ancha (x, y, ancho, alto del cuerpo)
const GIFT_SHAPES = [
  { x: 5, y: 15, w: 22, h: 16 },
  { x: 8, y: 12, w: 16, h: 19 },
  { x: 3, y: 18, w: 26, h: 13 },
];
// Motivos del estampado (3×3) y moño (16×6). x = pinta, . = vacío
const MOTIFS = {
  heart: ['x.x', 'xxx', '.x.'],
  star:  ['.x.', 'xxx', '.x.'],
  flake: ['x.x', '.x.', 'x.x'],
};
const BOW = [
  '.OOO........OOO.',
  'OrrrO......OrrrO',
  'OrhrrO....OrrhrO',
  'OrrrrrOkkOrrrrrO',
  '.OrrrrOkkOrrrrO.',
  '..OOOOOkkOOOOO..',
];
const px = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const mapToRects = (rows, ox, oy, colors) => rows.flatMap((row, y) => [...row].map((ch, x) => (colors[ch] ? px(ox + x, oy + y, 1, 1, colors[ch]) : ''))).join('');

function giftSvg(i, { locked }) {
  const st = GIFT_STYLES[(i * 3) % GIFT_STYLES.length];
  const b = GIFT_SHAPES[i % GIFT_SHAPES.length];
  const id = `g${i}`;
  const lid = { x: b.x - 1, y: b.y - 5, w: b.w + 2, h: 5 };
  const cx = 16; // centro del listón
  // Estampado: un motivo cada 6 px, en filas alternadas
  const pattern = st.motif === 'stripe'
    ? `<pattern id="${id}p" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6 L6 0 M-1 1 L1 -1 M5 7 L7 5" stroke="${st.print}" stroke-width="2" shape-rendering="crispEdges"/></pattern>`
    : `<pattern id="${id}p" width="8" height="8" patternUnits="userSpaceOnUse">${mapToRects(MOTIFS[st.motif], 1, 1, { x: st.print })}${px(6, 6, 1, 1, st.print)}</pattern>`;
  const body = [
    px(b.x - 1, b.y - 1, b.w + 2, b.h + 2, INK),          // contorno
    px(b.x, b.y, b.w, b.h, st.paper),                     // papel
    `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="url(#${id}p)"/>`,
    px(b.x + b.w - 3, b.y, 3, b.h, st.shade),             // sombra lateral
    px(b.x, b.y + b.h - 2, b.w, 2, st.shade),             // sombra inferior
    px(b.x, b.y, b.w, 1, st.shade),                       // sombra que deja la tapa
    px(cx - 2, b.y, 4, b.h, st.ribbon),                   // listón vertical
    px(cx + 1, b.y, 1, b.h, st.ribbonDark),
    px(cx - 2, b.y, 1, b.h, '#ffffff55'),                 // brillo del listón
  ].join('');
  const lidSvg = [
    px(lid.x - 1, lid.y - 1, lid.w + 2, lid.h + 2, INK),
    px(lid.x, lid.y, lid.w, lid.h, st.paper),
    px(lid.x, lid.y, lid.w, 1, '#ffffff66'),               // brillo de la tapa
    px(lid.x + lid.w - 3, lid.y, 3, lid.h, st.shade),
    px(cx - 2, lid.y, 4, lid.h, st.ribbon),
    px(cx + 1, lid.y, 1, lid.h, st.ribbonDark),
    mapToRects(BOW, cx - 8, lid.y - 6, { O: INK, r: st.ribbon, h: '#ffffff', k: st.ribbonDark }),
  ].join('');
  // Candadito colgando del listón (solo si está bloqueado)
  const lock = locked ? [
    px(cx - 2, b.y + 4, 4, 1, INK), px(cx - 3, b.y + 5, 1, 2, INK), px(cx + 2, b.y + 5, 1, 2, INK),
    px(cx - 4, b.y + 7, 8, 6, INK), px(cx - 3, b.y + 8, 6, 4, '#e9b949'), px(cx - 3, b.y + 8, 6, 1, '#fff3c4'),
    px(cx - 1, b.y + 9, 2, 2, INK),
  ].join('') : '';
  // Interior oscuro: se ve cuando la tapa sale volando
  const inner = px(b.x, b.y, b.w, 3, st.shade) + px(b.x, b.y, b.w, 1, INK);
  return `<svg class="adv-svg" viewBox="0 0 32 34" shape-rendering="crispEdges" aria-hidden="true">
      <defs>${pattern}</defs>
      <g class="adv-body">${body}${inner.replace(/<rect/g, '<rect class="adv-inner"')}${lock}</g>
      <g class="adv-lid">${lidSvg}</g>
    </svg>`;
}

function premioLabel(p) {
  if (p?.tipo === 'tickets') return `+${Number(p.cantidad) || 0} 🎟️`;
  if (p?.tipo === 'cupon') return 'Cupón 🎫';
  return '';
}


/* ---------- árbol de esferas ----------
   Los días 1 a 20 son esferas colgadas del pino; del 21 al 24, regalos
   debajo del árbol. El árbol se dibuja en una cuadrícula de 64×80. */
const ORB_DAYS = 20;
// El árbol se dibuja en una cuadrícula de 96×120. Pisos: [arriba, abajo, medio ancho máximo]
const TREE_W = 96, TREE_H = 120, TREE_CX = 48;
const TIERS = [[10, 30, 11], [22, 45, 18], [35, 60, 25], [48, 75, 32], [62, 90, 38], [76, 104, 45]];
// Esferas por piso (1+2+3+4+4+6 = 20), repartidas con espacio parejo para que no choquen
const ORB_ROWS = [1, 2, 3, 4, 4, 6];
const ORB_SPOTS = ORB_ROWS.flatMap((count, t) => {
  const [top, bottom, max] = TIERS[t];
  const y = bottom - 5;
  const hw = (max * (y - top)) / (bottom - top) - 3; // margen para que no se salgan del borde
  return Array.from({ length: count }, (_, k) => {
    const x = count === 1 ? TREE_CX : TREE_CX - hw + (2 * hw * k) / (count - 1);
    return [x, y + (k % 2 ? 2 : -1)]; // pequeño zigzag para que se vea natural
  });
});
// Qué día cuelga en cada lugar (de arriba hacia abajo, de izquierda a derecha)
const ORB_ORDER = [1, 7, 14, 3, 18, 10, 5, 20, 12, 2, 16, 8, 19, 4, 11, 15, 6, 13, 9, 17];
const ORB_COLORS = [
  { fill: '#2f6fed', shade: '#1f4fb8', band: '#7fb2ff' },
  { fill: '#ff7eb6', shade: '#c2457f', band: '#ffd6e8' },
  { fill: '#e9b949', shade: '#a87a1c', band: '#fff3c4' },
  { fill: '#d1495b', shade: '#8e2433', band: '#ffb3bd' },
  { fill: '#7fb2ff', shade: '#2f6fed', band: '#ffffff' },
  { fill: '#c2457f', shade: '#7d2550', band: '#ff7eb6' },
];

function treeSvg() {
  const C = { out: INK, dark: '#14472a', core: '#1f6a37', mid: '#2f8a43', light: '#4fae5c', hi: '#8fd27a', snow: '#ffffff', snow2: '#dbe9ff' };
  const halfAt = ([top, bottom, max], y) => Math.round(2 + ((max - 2) * (y - top)) / (bottom - top));
  let out = '';
  // tronco con veta
  out += px(41, 102, 14, 14, INK) + px(42, 103, 12, 12, '#6f4e37') + px(42, 103, 3, 12, '#a8754f') + px(50, 103, 4, 12, '#4a3222') + px(46, 106, 1, 6, '#4a3222');

  // pisos de abajo hacia arriba, para que cada piso de arriba quede encima del de abajo
  for (let t = TIERS.length - 1; t >= 0; t--) {
    const tier = TIERS[t];
    const [top, bottom] = tier;
    for (let y = top; y <= bottom; y++) {
      let hw = halfAt(tier, y);
      const x0 = TREE_CX - hw;
      const w = hw * 2;
      // contorno
      out += px(x0 - 1, y, w + 2, 1, C.out);
      // volumen: luz a la izquierda, sombra a la derecha, con tramado de 16 bits en los cambios
      const a = Math.round(w * 0.22), b = Math.round(w * 0.42), c = Math.round(w * 0.7), d = Math.round(w * 0.86);
      out += px(x0, y, w, 1, C.mid);
      out += px(x0, y, a, 1, C.light);
      if (y % 2) out += px(x0 + a, y, 1, 1, C.light);
      out += px(x0 + c, y, w - c, 1, C.core);
      if (y % 2 === 0) out += px(x0 + c - 1, y, 1, 1, C.core);
      out += px(x0 + d, y, w - d, 1, C.dark);
      if (w > 6 && (y - top) % 4 === 1) out += px(x0 + 1, y, 1, 1, C.hi);
      // agujas: textura de ramitas en diagonal
      if (w > 8 && (y + t) % 3 === 0) out += px(x0 + b + ((y * 5) % Math.max(1, c - b)), y, 2, 1, C.core);
    }
    // puntas de las ramas que caen en el borde de abajo (festón)
    const hwB = halfAt(tier, bottom);
    for (let x = TREE_CX - hwB; x < TREE_CX + hwB; x += 4) {
      const lit = x < TREE_CX - hwB * 0.4;
      out += px(x - 1, bottom + 1, 4, 1, C.out) + px(x, bottom + 1, 2, 1, lit ? C.light : x > TREE_CX + hwB * 0.4 ? C.dark : C.mid);
      out += px(x, bottom + 2, 2, 1, C.out);
      // nieve en las puntas
      if ((x + t) % 8 < 4) out += px(x, bottom, 2, 1, x < TREE_CX ? C.snow : C.snow2);
    }
    // sombra que deja este piso sobre el de abajo
    if (t < TIERS.length - 1) {
      const lower = TIERS[t + 1];
      for (let k = 3; k <= 4; k++) {
        const y = bottom + k;
        const hl = halfAt(lower, y);
        const hs = Math.min(hwB, hl - 1);
        out += `<rect x="${TREE_CX - hs}" y="${y}" width="${hs * 2}" height="1" fill="#0b2e1a" opacity="${k === 3 ? 0.55 : 0.3}"/>`;
      }
    }
    // nieve sobre el lado iluminado
    for (let y = top + 2; y < bottom - 1; y += 3) out += px(TREE_CX - halfAt(tier, y), y, 2, 1, C.snow);
  }

  // guirnalda dorada que cruza cada piso
  const tinsel = ['#e9b949', '#fff3c4', '#e9b949', '#ff7eb6'];
  TIERS.forEach((tier, t) => {
    if (t === 0) return;
    const [top, bottom] = tier;
    const y0 = top + Math.round((bottom - top) * 0.35);
    const y1 = top + Math.round((bottom - top) * 0.62);
    const h0 = halfAt(tier, y0) - 1;
    const h1 = halfAt(tier, y1) - 1;
    const x0 = TREE_CX - h0, x1 = TREE_CX + h1;
    const steps = Math.round((x1 - x0) / 2);
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const x = Math.round(x0 + (x1 - x0) * u);
      const y = Math.round(y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 3);
      out += px(x, y, 2, 1, tinsel[(k + t) % tinsel.length]);
    }
  });

  // lucecitas que parpadean, repartidas por los pisos
  const lc = ['#ff7eb6', '#e9b949', '#7fb2ff', '#ffffff'];
  let n = 0;
  TIERS.forEach((tier, t) => {
    const [top, bottom] = tier;
    for (let y = top + 4; y < bottom - 2; y += 5) {
      const hw = halfAt(tier, y) - 2;
      for (let x = TREE_CX - hw + ((y * 3 + t) % 5); x < TREE_CX + hw; x += 9) {
        out += `<rect class="adv-light" style="--d:${(n % 4) * 0.35}s" x="${x}" y="${y}" width="1" height="1" fill="${lc[n % 4]}"/>`;
        n++;
      }
    }
  });

  // estrella de la punta con brillo
  const star = [
    '....x....',
    '...xyx...',
    '...xyx...',
    'xxxxyyxxx',
    '.xyyyyyx.',
    '..xyyyx..',
    '..xyxyx..',
    '.xx...xx.',
  ];
  out += `<circle class="adv-halo" cx="${TREE_CX}" cy="6" r="9" fill="url(#adv-star-glow)"/>`;
  out += `<g class="adv-topstar">${mapToRects(star, TREE_CX - 4, 1, { x: '#e9b949', y: '#fff3c4' })}</g>`;
  return `<svg class="adv-tree" viewBox="0 0 ${TREE_W} ${TREE_H}" shape-rendering="crispEdges" aria-hidden="true">
      <defs><radialGradient id="adv-star-glow"><stop offset="0" stop-color="#fff3c4" stop-opacity=".8"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient></defs>
      ${out}</svg>`;
}

function orbSvg(i, { locked }) {
  const c = locked ? { fill: '#8a93a6', shade: '#5d6577', band: '#c9cfdb' } : ORB_COLORS[i % ORB_COLORS.length];
  const half = [2, 4, 5, 5, 6, 6, 6, 6, 6, 5, 5, 4, 2];
  let out = px(6, 0, 2, 1, INK) + px(5, 1, 4, 3, INK) + px(6, 2, 2, 1, '#e9b949'); // gancho y tapita
  half.forEach((hw, r) => {
    const y = 3 + r;
    out += px(7 - hw - 1, y, hw * 2 + 2, 1, INK);
  });
  out += px(7 - 2, 2, 4, 1, INK) + px(7 - 2, 3 + 13, 4, 1, INK);
  half.forEach((hw, r) => {
    const y = 3 + r;
    out += px(7 - hw, y, hw * 2, 1, c.fill);
    out += px(7 + hw - 2, y, 2, 1, c.shade);
    if (r === 6 || r === 7) out += px(7 - hw, y, hw * 2, 1, c.band);
  });
  out += px(3, 5, 2, 2, '#ffffff') + px(5, 4, 1, 1, '#ffffff');
  if (locked) out += px(9, 11, 5, 1, INK) + px(9, 11, 1, 2, INK) + px(13, 11, 1, 2, INK) + px(8, 13, 7, 5, INK) + px(9, 14, 5, 3, '#e9b949') + px(11, 15, 1, 1, INK);
  return `<svg class="adv-orb-svg" viewBox="0 0 15 18" shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
}


/* ---------- fondo: ciudad de arena navideña en pixel art ----------
   Cuadrícula de 160×110. Capas: acantilados lejanos, torres y murallas
   de arena con puertas iluminadas, guirnaldas de luces, pinitos, faroles
   y dunas. Cada capa se mueve distinto al deslizar (efecto parallax). */
function sceneSvg() {
  const R = (x, y, w, h, f, cls = '') => `<rect${cls ? ` class="${cls}"` : ''} x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
  const SAND = '#d9a86a', SAND_LIT = '#f0c88c', SAND_SHADE = '#a8754f', SAND_DARK = '#7a5236';
  const GLOW = '#ffcf7a', GLOW_IN = '#fff1c8';

  // Torre con pisos que se van angostando y punta
  const tower = (x, base, w, h) => {
    let out = '';
    let y = base, cw = w, cx = x;
    const steps = 4;
    for (let k = 0; k < steps && cw > 2; k++) {
      const th = Math.round(h / steps);
      out += R(cx - 1, y - th - 1, cw + 2, th + 1, INK) + R(cx, y - th, cw, th, SAND) + R(cx, y - th, 1, th, SAND_LIT) + R(cx + cw - 2, y - th, 2, th, SAND_SHADE);
      out += R(cx - 1, y - th, cw + 2, 1, '#e94b5b', 'adv-garl'); // franja de lucecitas
      if (cw > 5) out += R(cx + Math.floor(cw / 2) - 1, y - th + 3, 2, 3, GLOW, 'adv-win');
      y -= th; cx += 1; cw -= 2;
    }
    out += R(cx + Math.floor(cw / 2) - 1, y - 6, 2, 6, SAND_SHADE) + R(cx + Math.floor(cw / 2), y - 9, 1, 3, SAND_DARK);
    return out;
  };
  // Arco iluminado (puerta)
  const arch = (x, y, w, h) => R(x - 1, y - 1, w + 2, h + 1, SAND_DARK) + R(x + 1, y - 2, w - 2, 1, SAND_DARK)
    + R(x, y, w, h, GLOW) + R(x + 1, y - 1, w - 2, 1, GLOW) + R(x + 2, y + 2, w - 4, h - 2, GLOW_IN) + R(x + 2, y + h - 4, w - 4, 4, '#8a5a35');
  // Pinito navideño
  const pine = (x, base, h) => {
    let out = R(x - 1, base - 2, 2, 2, '#4a3222');
    for (let r = 0; r < h; r++) { const hw = Math.max(1, Math.round((r / h) * (h / 2.4))); out += R(x - hw, base - 2 - h + r, hw * 2, 1, r % 3 === 0 ? '#1f6332' : '#2f8a43'); }
    const lights = ['#ff7eb6', '#e9b949', '#7fb2ff', '#e94b5b'];
    for (let r = 3; r < h; r += 3) out += R(x - Math.round((r / h) * (h / 2.4)) + ((r * 7) % 3), base - 2 - h + r, 1, 1, lights[r % 4], 'adv-light');
    out += R(x - 1, base - h - 4, 2, 2, '#ffe27a', 'adv-light');
    return out;
  };
  // Farol de vidrio con brillo
  const lantern = (x, base) => `<circle class="adv-halo" cx="${x + 2}" cy="${base - 6}" r="9" fill="url(#adv-glow)"/>`
    + R(x - 1, base - 3, 6, 3, SAND_DARK) + R(x, base - 10, 4, 7, GLOW_IN) + R(x + 1, base - 12, 2, 2, GLOW) + R(x, base - 10, 1, 7, '#ffffff');

  // Guirnalda colgando entre dos puntos (bombillas que parpadean)
  const garland = (x1, y1, x2, y2, sag, offset = 0) => {
    const colors = ['#e94b5b', '#e9b949', '#3fa34d', '#ff7eb6', '#7fb2ff'];
    let out = `<path d="M${x1} ${y1} Q${(x1 + x2) / 2} ${Math.max(y1, y2) + sag} ${x2} ${y2}" stroke="#3a2a22" stroke-width=".5" fill="none" shape-rendering="auto"/>`;
    const n = Math.max(4, Math.round(Math.abs(x2 - x1) / 4));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const qx = (1 - t) ** 2 * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
      const qy = (1 - t) ** 2 * y1 + 2 * (1 - t) * t * (Math.max(y1, y2) + sag) + t * t * y2;
      out += `<rect class="adv-light" style="--d:${((k + offset) % 3) * .45}s" x="${Math.round(qx)}" y="${Math.round(qy) + 1}" width="1" height="1" fill="${colors[(k + offset) % colors.length]}"/>`;
    }
    return out;
  };

  // --- capa lejana: mesetas y acantilados ---
  const far = `<g class="adv-layer" data-depth=".18">
      <path d="M0 62 L6 50 L14 48 L18 38 L26 36 L30 46 L40 48 L44 56 L60 58 L66 44 L74 42 L80 54 L96 56 L104 40 L110 34 L118 36 L122 48 L136 50 L142 42 L152 40 L160 46 L160 110 L0 110 Z" fill="#4a3150"/>
      <path d="M0 70 L10 62 L22 64 L34 58 L48 66 L62 62 L80 68 L98 60 L114 64 L130 58 L146 64 L160 60 L160 110 L0 110 Z" fill="#5d3d55"/>
    </g>`;

  // --- ciudad: torres, cúpula, muralla con almenas y puertas ---
  let city = '';
  city += tower(8, 78, 12, 42) + tower(22, 78, 10, 52) + tower(34, 78, 12, 36);
  city += tower(128, 78, 12, 40) + tower(144, 78, 10, 30);
  // cúpula grande
  const dome = [[96, 54, 20], [94, 56, 24], [92, 58, 28], [91, 60, 30], [90, 62, 32], [90, 64, 32], [89, 66, 34], [89, 68, 34]];
  for (const [x, y, w] of dome) city += R(x - 1, y - 1, w + 2, 2, INK);
  for (const [x, y, w] of dome) city += R(x, y, w, 2, SAND) + R(x, y, 3, 2, SAND_LIT) + R(x + w - 5, y, 5, 2, SAND_SHADE);
  city += R(105, 50, 2, 4, SAND_SHADE) + R(105, 47, 2, 2, '#ffe27a', 'adv-light');
  city += garland(90, 64, 123, 64, 3, 2);
  // muralla
  city += R(0, 69, 160, 1, INK) + R(0, 70, 160, 20, SAND) + R(0, 70, 160, 1, SAND_LIT) + R(0, 86, 160, 4, SAND_SHADE);
  for (let x = 0; x < 160; x += 6) city += R(x, 66, 3, 4, SAND) + R(x, 65, 3, 1, INK) + R(x + 2, 66, 1, 4, SAND_SHADE);
  // texturita de bloques
  for (let x = 3, k = 0; x < 160; x += 9, k++) city += R(x, 74 + (k % 3) * 4, 4, 1, SAND_SHADE);
  city += arch(12, 76, 9, 14) + arch(46, 74, 12, 16) + arch(100, 75, 11, 15) + arch(138, 77, 8, 13);
  // guirnaldas entre torres y sobre la muralla
  city += garland(14, 46, 27, 36, 6, 0) + garland(27, 36, 40, 50, 6, 1) + garland(40, 50, 60, 66, 8, 2) + garland(0, 67, 46, 67, 5, 3)
        + garland(60, 67, 100, 67, 4, 1) + garland(110, 67, 133, 44, 6, 4) + garland(133, 44, 149, 54, 5, 0);
  // pinitos sobre la muralla
  city += pine(64, 66, 18) + pine(122, 66, 14) + pine(4, 66, 12);

  // --- primer plano: dunas, faroles, rocas ---
  const front = `<g class="adv-layer" data-depth="0">
      ${R(0, 90, 160, 20, '#c8935b')}
      <path d="M0 92 Q20 88 40 92 T80 91 T120 93 T160 90 L160 110 L0 110 Z" fill="#e2b47a" shape-rendering="auto"/>
      <path d="M0 99 Q30 95 60 99 T120 98 T160 100 L160 110 L0 110 Z" fill="#f0c88c" shape-rendering="auto"/>
      ${R(18, 96, 10, 1, '#d29d63')}${R(70, 102, 14, 1, '#d29d63')}${R(122, 97, 12, 1, '#d29d63')}
      ${lantern(6, 98)}${lantern(150, 98)}
      ${R(140, 92, 8, 4, '#8a5a35')}${R(142, 90, 5, 2, '#a8754f')}${R(12, 93, 6, 3, '#8a5a35')}
    </g>`;

  return `<svg class="adv-scene-svg" viewBox="0 0 160 110" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges" aria-hidden="true">
      <defs><radialGradient id="adv-glow"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".75"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient></defs>
      ${far}
      <g class="adv-layer" data-depth=".08">${city}</g>
      ${front}
    </svg>`;
}

export async function initAdviento({ toast, audio, openCoupon, onSeason }) {
  const $ = (sel) => document.querySelector(sel);
  const root = $('#adviento-root');
  const [content] = await Promise.all([loadContent(), syncClock()]);
  const { year, byDay } = content;

  // Fondo de la ciudad navideña + parallax al deslizar
  const sceneEl = $('#adviento-scene');
  if (sceneEl) sceneEl.innerHTML = sceneSvg();
  const layers = sceneEl ? [...sceneEl.querySelectorAll('.adv-layer')] : [];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let parTicking = false;
  function parallax() {
    parTicking = false;
    if (reduceMotion || !sceneEl || root.closest('.view:not(.is-active)')) return;
    const box = sceneEl.getBoundingClientRect();
    const offset = box.top + box.height / 2 - window.innerHeight / 2;
    layers.forEach((l) => { l.style.transform = `translateY(${(offset * Number(l.dataset.depth)) / 6}px)`; });
  }
  window.addEventListener('scroll', () => { if (!parTicking) { parTicking = true; requestAnimationFrame(parallax); } }, { passive: true });

  if (content.error) { $('#adviento-error').hidden = false; $('#adviento-error').textContent = content.error; }

  let observer = null;
  function render() {
    const states = Array.from({ length: DAYS }, (_, i) => dayState(year, i + 1));
    const opened = states.filter((st) => st === 'opened').length;
    const pending = states.filter((st) => st === 'today' || st === 'late').length;
    const left = daysToChristmas(year);
    const seen = new Set([...root.querySelectorAll('.is-in')].map((el) => el.dataset.key));

    $('#adviento-count').textContent = left > 0 ? `Faltan ${left} día${left === 1 ? '' : 's'} para Navidad` : left === 0 ? '¡Feliz Navidad!' : 'Navidad ya pasó… ¡pero los regalos siguen aquí!';
    $('#adviento-progress').textContent = `${opened}/${DAYS} regalitos abiertos${pending ? ` · ${pending} esperándote` : ''}`;
    $('#adviento-bar').style.width = `${(opened / DAYS) * 100}%`;

    const labelOf = (state, day, info) => ({
      locked: `Día ${day}, bloqueado hasta el ${day} de diciembre`,
      today: `Día ${day}, ¡se abre hoy!`,
      late: `Día ${day}, disponible`,
      opened: `Día ${day}, abierto: ${info.titulo || ''}`,
      expired: `Día ${day}, ya cerró`,
    }[state]);
    const extras = (state) => `
      ${state === 'today' ? '<span class="adv-tag" aria-hidden="true">¡HOY!</span><span class="adv-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i></span>' : ''}
      ${state === 'late' ? '<span class="adv-tag is-late" aria-hidden="true">¡ÁBREME!</span>' : ''}`;

    // Esferas del árbol (días 1 a 20)
    const orbs = ORB_SPOTS.map(([x, y], slot) => {
      const day = ORB_ORDER[slot];
      const i = day - 1;
      const state = states[i];
      const info = byDay.get(day) || {};
      const locked = state === 'locked' || state === 'expired';
      const key = `o${day}`;
      const shards = Array.from({ length: 8 }, (_, k) => `<i style="--k:${k}"></i>`).join('');
      return `
        <button type="button" class="adv-stop adv-orb is-${state}${seen.has(key) ? ' is-in' : ''}" data-day="${day}" data-key="${key}"
                style="left:${(x / TREE_W) * 100}%;top:${(y / TREE_H) * 100}%;--n:${slot};--c:${(ORB_COLORS[i % ORB_COLORS.length]).fill}" aria-label="${escapeHtml(labelOf(state, day, info))}">
          ${state === 'opened'
            ? `<span class="adv-bubble" aria-hidden="true">${escapeHtml(info.emoji || '⭐')}</span>`
            : `${orbSvg(i, { locked })}<span class="adv-orb-num" aria-hidden="true">${day}</span>`}
          <span class="adv-shards" aria-hidden="true">${shards}</span>
          ${state === 'today' ? '<span class="adv-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i></span>' : ''}
        </button>`;
    }).join('');

    // Regalos debajo del árbol (días 21 a 24)
    const gifts = states.slice(ORB_DAYS).map((state, k) => {
      const i = ORB_DAYS + k;
      const day = i + 1;
      const info = byDay.get(day) || {};
      const inside = state === 'opened' ? escapeHtml(info.emoji || '⭐') : '';
      const key = `l${day}`;
      return `
        <button type="button" class="adv-stop adv-present is-${state}${day === DAYS ? ' is-final' : ''}${seen.has(key) ? ' is-in' : ''}" data-day="${day}" data-key="${key}"
                style="--n:${k}" aria-label="${escapeHtml(labelOf(state, day, info))}">
          <span class="adv-gift">
            ${giftSvg(i, { locked: state === 'locked' || state === 'expired' })}
            ${inside ? `<span class="adv-inside">${inside}</span>` : ''}
          </span>
          <span class="adv-num"><span>${day}</span></span>
          ${state === 'opened' ? '<span class="adv-star" aria-hidden="true">★</span>' : ''}
          ${extras(state)}
        </button>`;
    }).join('');

    root.innerHTML = `
      <div class="adv-tree-wrap">${treeSvg()}${orbs}</div>
      <div class="adv-presents">${gifts}</div>`;

    // Puntito en la pestaña cuando hay algo por abrir
    $('#adviento-dot').hidden = pending === 0;
    onSeason?.(inSeason(year) || security.unlocked);
    watchScroll();
  }

  /* ---------- animaciones al deslizar ---------- */
  function watchScroll() {
    const items = root.querySelectorAll('.adv-stop');
    if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
    observer?.disconnect();
    observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); observer.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.2 });
    items.forEach((el) => { if (!el.classList.contains('is-in')) observer.observe(el); });
  }
  document.querySelector('[data-view="adviento"]')?.addEventListener('click', () => requestAnimationFrame(() => { root.innerHTML = ''; render(); }));

  /* ---------- modal de la puerta ---------- */
  const modal = $('#adviento-modal');
  let couponCode = null;
  function showDoor(day, { preview = false, result = null } = {}) {
    const info = byDay.get(day) || {};
    $('#adv-modal-kicker').textContent = preview ? `★ VISTA PREVIA · DÍA ${day} ★` : `★ ${day} DE DICIEMBRE ★`;
    $('#adv-modal-emoji').textContent = info.emoji || '🎁';
    $('#adv-modal-title').textContent = info.titulo || `Día ${day}`;
    $('#adv-modal-text').textContent = info.mensaje || 'Hoy no hay nota, pero igual te quiero.';
    const prize = $('#adv-modal-prize');
    const p = info.premio;
    couponCode = result?.coupon?.code || null;
    if (preview) {
      prize.hidden = !p;
      prize.textContent = p ? `Premio: ${premioLabel(p)}${p.tipo === 'cupon' ? ` «${p.titulo}»` : ''} (no se entrega en vista previa)` : '';
    } else if (result?.tickets) {
      prize.hidden = false; prize.textContent = `¡Ganaste +${result.tickets} 🎟️!`;
    } else if (result?.coupon) {
      prize.hidden = false; prize.textContent = `¡Ganaste un cupón! ${result.coupon.emoji} ${result.coupon.title}`;
    } else if (p && !result) {
      prize.hidden = false; prize.textContent = `Premio de este día: ${premioLabel(p)}${p.tipo === 'cupon' ? ` «${p.titulo}»` : ''} (ya cobrado)`;
    } else {
      prize.hidden = true;
    }
    $('#adv-modal-coupon').hidden = !couponCode;
    const card = $('#adv-card');
    card.classList.remove('is-popping'); void card.offsetWidth; card.classList.add('is-popping');
    $('#adv-confetti').innerHTML = result ? Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}">${['♥', '★', '❄'][i % 3]}</i>`).join('') : '';
    modal.hidden = false;
    $('#adv-modal-close').focus();
  }
  const closeDoor = () => { modal.hidden = true; };
  $('#adv-modal-close').addEventListener('click', closeDoor);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeDoor(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeDoor(); });
  $('#adv-modal-coupon').addEventListener('click', () => { const c = couponCode; closeDoor(); if (c) openCoupon(c); });

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-day]');
    if (!btn) return;
    const day = Number(btn.dataset.day);
    const state = dayState(year, day);
    if (state === 'opened') { audio.play('click'); showDoor(day); return; }
    if (state === 'locked' || state === 'expired') {
      if (security.unlocked) { showDoor(day, { preview: true }); return; }
      btn.classList.remove('is-shaking'); void btn.offsetWidth; btn.classList.add('is-shaking');
      audio.play('hit');
      toast(state === 'locked' ? `🔒 Este regalito se abre el ${day} de diciembre. ¡Paciencia, ingeniero!` : '🔒 Este regalito ya cerró.');
      return;
    }
    if (btn.classList.contains('is-unwrapping')) return;
    // Primero se desenvuelve el regalo (la tapa sale volando) y luego aparece la sorpresa
    btn.classList.add('is-unwrapping');
    audio.play('word');
    setTimeout(() => {
      const info = byDay.get(day) || {};
      const result = store.openAdventDoor(keyOf(year, day), info.premio);
      if (!result) { render(); return; }
      audio.play(result.coupon ? 'coupon' : 'powerup');
      registrar('Adviento', `Abrió el día ${day}: «${info.titulo || ''}»`, { tickets: store.state.tickets });
      showDoor(day, { result });
      render();
    }, 650);
  });

  security.onChange(render);
  // Si la app queda abierta, a medianoche aparece la puerta nueva
  setInterval(render, 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncClock().then(render); });

  render();
  return { render };
}
