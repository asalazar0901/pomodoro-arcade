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
   Edificio de bloques con 24 ventanas. Al deslizar, las ventanas se
   encienden una tras otra.
   ===================================================================== */

const INK = '#1b1b26';
const px = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`;
const mapToRects = (rows, ox, oy, colors) => rows.flatMap((row, y) => [...row].map((ch, x) => (colors[ch] ? px(ox + x, oy + y, 1, 1, colors[ch]) : ''))).join('');

function premioLabel(p) {
  if (p?.tipo === 'tickets') return `+${Number(p.cantidad) || 0} 🎟️`;
  if (p?.tipo === 'cupon') return 'Cupón 🎫';
  return '';
}


/* ---------- edificio de bloques de juguete ----------
   Un edificio de 6 pisos hecho de bloques con botoncitos, con 4 ventanas
   por piso: una ventana por día (24). Se dibuja en una cuadrícula de 96×166.
   Las ventanas bloqueadas tienen la cortina cerrada; la de hoy brilla;
   al abrirla se corren las cortinas y se prende la luz. */
const B_W = 96, B_H = 166;
const B_X = 10, B_RIGHT = 86;               // paredes
const FLOOR_TOP = 26, FLOOR_H = 18, FLOORS = 6;
const WIN_W = 13, WIN_H = 12;
// Color de los bloques de cada piso (de arriba hacia abajo)
const FLOOR_COLORS = [
  { base: '#2f6fed', lit: '#5b8ff5', shade: '#1f4fb8', line: '#2456c7' }, // azul
  { base: '#ff7eb6', lit: '#ffa3cb', shade: '#d4568f', line: '#e865a0' }, // rosa
  { base: '#a8754f', lit: '#c89466', shade: '#7a5236', line: '#8e6140' }, // café
  { base: '#7fb2ff', lit: '#a6caff', shade: '#4f86d6', line: '#6a9ff0' }, // azul cielo
  { base: '#c2457f', lit: '#d96a9c', shade: '#8e2f5c', line: '#a83a6c' }, // frambuesa
  { base: '#6f4e37', lit: '#8c6849', shade: '#4a3222', line: '#5d412d' }, // chocolate
];
// Posición de cada ventana (x, y en la cuadrícula) — día 1 arriba a la izquierda
const WINDOWS = Array.from({ length: DAYS }, (_, i) => {
  const floor = Math.floor(i / 4), col = i % 4;
  const gap = (B_RIGHT - B_X - 4 * WIN_W) / 5;
  return { x: B_X + gap + col * (WIN_W + gap), y: FLOOR_TOP + floor * FLOOR_H + 3, floor };
});

/** Fila de botoncitos (studs) de un bloque de juguete. */
function studs(x0, x1, y, color, lit, shade) {
  let out = '';
  for (let x = x0 + 1; x + 3 <= x1; x += 5) out += px(x - 1, y - 1, 5, 3, INK) + px(x, y, 3, 2, color) + px(x, y, 1, 2, lit) + px(x + 2, y, 1, 2, shade);
  return out;
}

function buildingSvg() {
  let out = '';
  const bw = B_RIGHT - B_X;
  // sombra del edificio
  out += px(B_RIGHT + 1, FLOOR_TOP, 3, FLOORS * FLOOR_H + 22, 'rgba(0,0,0,.25)');

  // --- techo: placa con botoncitos, nieve, chimenea y letrero de corazón ---
  out += px(B_X + 52, 6, 10, 14, INK) + px(B_X + 53, 7, 8, 13, '#a8754f') + px(B_X + 53, 7, 2, 13, '#c89466') + px(B_X + 58, 7, 3, 13, '#7a5236');
  out += px(B_X + 51, 4, 12, 4, INK) + px(B_X + 52, 5, 10, 2, '#ffffff');
  const heart = ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'];
  out += `<g class="adv-neon">${mapToRects(heart, B_X + 12, 9, { x: '#ff7eb6' })}</g>` + px(B_X + 15, 15, 1, 6, INK);
  out += studs(B_X + 2, B_RIGHT - 2, 21, '#1c2f57', '#2f6fed', '#101b36');
  out += px(B_X - 3, 22, bw + 6, 5, INK) + px(B_X - 2, 23, bw + 4, 3, '#1c2f57') + px(B_X - 2, 23, bw + 4, 1, '#2f6fed');
  // nieve sobre el techo
  for (let x = B_X - 2; x < B_RIGHT + 2; x++) out += px(x, 22 - ((x * 7) % 3 === 0 ? 1 : 0), 1, 1, '#ffffff');

  // --- pisos de bloques ---
  for (let f = 0; f < FLOORS; f++) {
    const c = FLOOR_COLORS[f];
    const y0 = FLOOR_TOP + f * FLOOR_H;
    out += px(B_X - 1, y0, bw + 2, FLOOR_H, INK) + px(B_X, y0, bw, FLOOR_H - 1, c.base);
    // ladrillos: hileras de 3 px con juntas escalonadas
    for (let r = 0; r * 3 < FLOOR_H - 1; r++) {
      const y = y0 + r * 3;
      out += px(B_X, y + 2, bw, 1, c.line);
      for (let x = B_X + ((r % 2) ? 4 : 0); x < B_RIGHT; x += 8) out += px(x, y, 1, 2, c.line);
    }
    out += px(B_X, y0, 2, FLOOR_H - 1, c.lit) + px(B_RIGHT - 3, y0, 3, FLOOR_H - 1, c.shade);
    // cornisa entre pisos con botoncitos a los lados
    out += px(B_X - 2, y0 + FLOOR_H - 1, bw + 4, 2, INK) + px(B_X - 1, y0 + FLOOR_H - 1, bw + 2, 1, '#f6ecdc');
    out += px(B_X - 3, y0 + 4, 2, 3, INK) + px(B_X - 2, y0 + 5, 1, 1, c.lit) + px(B_RIGHT + 1, y0 + 4, 2, 3, INK) + px(B_RIGHT + 1, y0 + 5, 1, 1, c.shade);
  }

  // --- planta baja: puerta con corona, lámparas y escalón ---
  const gy = FLOOR_TOP + FLOORS * FLOOR_H + 1;
  out += px(B_X - 1, gy, bw + 2, 22, INK) + px(B_X, gy, bw, 21, '#f6ecdc');
  for (let x = B_X; x < B_RIGHT; x += 6) out += px(x, gy, 1, 21, '#e5d6bd');
  out += px(B_X, gy, bw, 2, '#d8c3a5');
  const dx = 40, dw = 16;
  out += px(dx - 2, gy + 3, dw + 4, 18, INK) + px(dx, gy + 4, dw, 17, '#d1495b') + px(dx, gy + 4, 2, 17, '#e86b7b') + px(dx + dw - 3, gy + 4, 3, 17, '#8e2433');
  out += px(dx + dw / 2, gy + 4, 1, 17, INK) + px(dx + 5, gy + 12, 1, 2, '#e9b949') + px(dx + dw - 6, gy + 12, 1, 2, '#e9b949');
  // corona navideña en la puerta
  const wreath = ['..ggg..', '.g.r.g.', 'g.....g', 'g.....g', '.g...g.', '..grg..'];
  out += mapToRects(wreath, dx + 1, gy + 5, { g: '#2f8a43', r: '#e94b5b' }) + mapToRects(wreath, dx + dw - 8, gy + 5, { g: '#2f8a43', r: '#e94b5b' });
  // ventanitas de la planta baja (decorativas, con luz)
  // dos a cada lado de la puerta, con aire entre ellas y la puerta
  [B_X + 4, B_X + 16, B_RIGHT - 25, B_RIGHT - 13].forEach((x) => {
    out += px(x - 1, gy + 6, 11, 10, INK) + px(x, gy + 7, 9, 8, '#ffcf7a', ' class="adv-win"') + px(x + 4, gy + 7, 1, 8, INK) + px(x, gy + 10, 9, 1, INK);
  });
  out += px(dx - 6, gy + 21, dw + 12, 2, INK) + px(dx - 5, gy + 21, dw + 10, 1, '#c9cfdb');
  // placa verde de la base
  out += px(0, gy + 22, B_W, 6, INK) + px(1, gy + 23, B_W - 2, 4, '#3fa34d') + px(1, gy + 23, B_W - 2, 1, '#6cc477');
  for (let x = 2; x < B_W - 3; x += 5) out += px(x, gy + 21, 3, 2, '#3fa34d') + px(x, gy + 21, 1, 1, '#6cc477');

  // --- luces navideñas en zigzag por las orillas del edificio ---
  const lc = ['#e94b5b', '#e9b949', '#3fa34d', '#7fb2ff', '#ff7eb6'];
  let n = 0;
  for (let x = B_X - 2; x <= B_RIGHT + 2; x += 3) {
    const y = 27 + ((n % 2) ? 1 : 0);
    out += `<rect class="adv-light" style="--d:${(n % 3) * 0.4}s" x="${x}" y="${y}" width="1" height="2" fill="${lc[n % lc.length]}"/>`;
    n++;
  }
  for (let y = 30; y < gy; y += 4) {
    for (const x of [B_X - 2, B_RIGHT + 1]) {
      out += `<rect class="adv-light" style="--d:${(n % 3) * 0.4}s" x="${x}" y="${y}" width="1" height="1" fill="${lc[n % lc.length]}"/>`;
      n++;
    }
  }
  // humo de la chimenea
  out += `<g class="adv-smoke" shape-rendering="auto"><circle cx="${B_X + 57}" cy="2" r="2" fill="#dbe9ff"/><circle cx="${B_X + 60}" cy="-2" r="1.6" fill="#dbe9ff"/></g>`;
  return `<svg class="adv-building" viewBox="0 0 ${B_W} ${B_H}" shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
}

/** Ventana de un día: marco blanco, vidrio y cortinitas. */
function windowSvg(state) {
  const glass = { locked: '#1c2f57', expired: '#1c2f57', today: '#ffe27a', late: '#ffcf7a', opened: '#ffcf7a' }[state];
  const closed = state === 'locked' || state === 'expired';
  let out = px(0, 0, WIN_W, WIN_H, INK) + px(1, 1, WIN_W - 2, WIN_H - 2, '#f6ecdc');
  out += px(2, 2, WIN_W - 4, WIN_H - 5, glass, closed ? '' : ' class="adv-glass"');
  if (!closed) out += px(2, 2, WIN_W - 4, 2, '#fff3c4');
  // cortinas: cerradas cubren el vidrio; abiertas quedan recogidas a los lados
  const cw = closed ? 4 : 2;
  out += `<g class="adv-curtain adv-curtain-l">${px(2, 2, cw, WIN_H - 5, '#ff7eb6')}${px(2 + cw - 1, 2, 1, WIN_H - 5, '#c2457f')}</g>`;
  out += `<g class="adv-curtain adv-curtain-r">${px(WIN_W - 2 - cw, 2, cw, WIN_H - 5, '#ff7eb6')}${px(WIN_W - 2 - cw, 2, 1, WIN_H - 5, '#c2457f')}</g>`;
  out += px(2, 2, WIN_W - 4, 1, '#c2457f'); // barra de la cortina
  // repisa con nieve
  out += px(0, WIN_H - 3, WIN_W, 3, INK) + px(1, WIN_H - 2, WIN_W - 2, 1, '#ffffff');
  if (closed) out += px(5, 3, 3, 1, INK) + px(5, 3, 1, 3, INK) + px(7, 3, 1, 3, INK) + px(4, 5, 5, 4, INK) + px(5, 6, 3, 2, '#e9b949') + px(6, 6, 1, 1, INK);
  return `<svg class="adv-win-svg" viewBox="0 0 ${WIN_W} ${WIN_H}" shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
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
    // Ventanas del edificio (una por día)
    const windows = WINDOWS.map(({ x, y }, i) => {
      const day = i + 1;
      const state = states[i];
      const info = byDay.get(day) || {};
      const key = `w${day}`;
      const sparks = Array.from({ length: 8 }, (_, k) => `<i style="--k:${k}"></i>`).join('');
      return `
        <button type="button" class="adv-stop adv-window is-${state}${seen.has(key) ? ' is-in' : ''}" data-day="${day}" data-key="${key}"
                style="left:${(x / B_W) * 100}%;top:${(y / B_H) * 100}%;--n:${i}" aria-label="${escapeHtml(labelOf(state, day, info))}">
          ${windowSvg(state)}
          ${state === 'opened' ? `<span class="adv-win-emoji" aria-hidden="true">${escapeHtml(info.emoji || '⭐')}</span>` : ''}
          ${state === 'today' ? '<span class="adv-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i></span>' : ''}
          <span class="adv-plaque" aria-hidden="true">${day}</span>
          <span class="adv-shards" aria-hidden="true">${sparks}</span>
        </button>`;
    }).join('');

    root.innerHTML = `<div class="adv-tower">${buildingSvg()}${windows}</div>`;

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
