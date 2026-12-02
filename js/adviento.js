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
   Estación espacial de bloques con 24 puertitas. Al deslizar, las
   puertitas aparecen una tras otra.
   ===================================================================== */

const INK = '#1b1b26';
const px = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra}/>`;
const mapToRects = (rows, ox, oy, colors) => rows.flatMap((row, y) => [...row].map((ch, x) => (colors[ch] ? px(ox + x, oy + y, 1, 1, colors[ch]) : ''))).join('');

function premioLabel(p) {
  if (p?.tipo === 'tickets') return `+${Number(p.cantidad) || 0} 🎟️`;
  if (p?.tipo === 'cupon') return 'Cupón 🎫';
  return '';
}


/* ---------- estación espacial de bloques ----------
   Una esfera de bloques grises con un panel de 24 puertitas metálicas
   (4 × 6), luces naranjas en la orilla, cúpula, antena y una guirnalda
   con moño rojo. Abajo, en la plataforma, estamos nosotros dos, un
   robotito y una navecita. Se dibuja en una cuadrícula de 120×156. */
const S_W = 120, S_H = 156;
const S_CX = 60, S_CY = 66, S_R = 58;
const DOOR_W = 15, DOOR_H = 12, DOOR_GAP = 3;
const PANEL_X = S_CX - (4 * DOOR_W + 3 * DOOR_GAP) / 2;   // 25.5
const PANEL_Y = 22;
// Posición de cada puertita — día 1 arriba a la izquierda
const DOORS = Array.from({ length: DAYS }, (_, i) => ({
  x: PANEL_X + (i % 4) * (DOOR_W + DOOR_GAP),
  y: PANEL_Y + Math.floor(i / 4) * (DOOR_H + DOOR_GAP),
}));

function stationSvg() {
  const G = { out: INK, hi: '#c9cfdb', lit: '#a9b1c2', mid: '#8a93a6', dark: '#5d6577', deep: '#3d4352', line: '#6f788b' };
  let out = '';
  const halfAt = (y) => { const d = y + 0.5 - S_CY; return d * d >= S_R * S_R ? 0 : Math.round(Math.sqrt(S_R * S_R - d * d)); };

  // --- patas ---
  const leg = (x0, x1, top, bottom) => {
    let o = '';
    for (let y = top; y <= bottom; y++) {
      const t = (y - top) / (bottom - top);
      const x = Math.round(x0 + (x1 - x0) * t);
      o += px(x - 1, y, 7, 1, G.out) + px(x, y, 5, 1, G.mid) + px(x, y, 1, 1, G.lit) + px(x + 4, y, 1, 1, G.dark);
    }
    return o;
  };
  out += leg(30, 18, 108, 140) + leg(86, 98, 108, 140) + leg(57, 57, 118, 140);

  // --- esfera de bloques ---
  for (let y = S_CY - S_R; y < S_CY + S_R; y++) {
    const hw = halfAt(y);
    if (!hw) continue;
    const x0 = S_CX - hw, w = hw * 2;
    out += px(x0 - 1, y, w + 2, 1, G.out);
    // volumen: luz arriba a la izquierda, sombra abajo a la derecha (con tramado)
    const shadeStart = Math.round(w * (0.62 - (y - S_CY) / (S_R * 4)));
    out += px(x0, y, w, 1, G.mid);
    out += px(x0, y, Math.round(w * 0.28), 1, G.lit);
    if (y % 2) out += px(x0 + Math.round(w * 0.28), y, 1, 1, G.lit);
    out += px(x0 + shadeStart, y, w - shadeStart, 1, G.dark);
    if (y % 2 === 0) out += px(x0 + shadeStart - 1, y, 1, 1, G.dark);
    out += px(x0 + w - 3, y, 3, 1, G.deep);
    // juntas de los bloques: una línea cada 4 filas y juntas verticales escalonadas
    if ((y - S_CY + 200) % 4 === 0) out += px(x0, y, w, 1, G.line);
    else if ((y - S_CY + 200) % 4 === 2) for (let x = x0 + (((y >> 2) % 2) ? 3 : 7); x < x0 + w; x += 9) out += px(x, y - 1, 1, 3, G.line);
  }
  // bloques rojos de adorno (lado izquierdo) y placas con botoncitos
  for (const [x, y] of [[8, 58], [8, 66], [11, 74]]) out += px(x - 1, y - 1, 9, 5, G.out) + px(x, y, 7, 3, '#d1495b') + px(x, y, 7, 1, '#e86b7b');
  for (let x = 30; x < 92; x += 5) out += px(x, 12, 3, 2, G.hi) + px(x + 2, 12, 1, 2, G.dark);

  // --- cúpula de arriba con ventanitas ---
  out += px(40, 1, 40, 12, G.out) + px(41, 2, 38, 10, G.mid) + px(41, 2, 38, 2, G.lit) + px(72, 2, 7, 10, G.dark);
  for (let x = 44; x < 76; x += 6) out += px(x, 6, 4, 4, G.out) + px(x + 1, 7, 2, 2, '#ffcf7a', ' class="adv-win"');
  out += px(56, -6, 8, 8, G.out) + px(57, -5, 6, 6, G.mid) + px(59, -9, 2, 4, G.dark) + px(59, -10, 2, 1, '#e94b5b', ' class="adv-light"');

  // --- antena parabólica ---
  out += px(96, 14, 3, 12, G.out) + px(97, 14, 1, 12, G.mid);
  const dish = ['..xxxx..', '.xyyyyx.', 'xyyyyyyx', 'xyyyyyyx', '.xyyyyx.', '..xxxx..'];
  out += mapToRects(dish, 93, 6, { x: G.out, y: G.hi }) + px(99, 4, 1, 5, G.out) + px(99, 3, 1, 1, '#e94b5b', ' class="adv-light"');

  // --- panel hundido donde van las puertitas ---
  const pw = 4 * DOOR_W + 3 * DOOR_GAP, ph = 6 * DOOR_H + 5 * DOOR_GAP;
  out += px(PANEL_X - 4, PANEL_Y - 4, pw + 8, ph + 8, G.out) + px(PANEL_X - 3, PANEL_Y - 3, pw + 6, ph + 6, '#2a2f3b');
  out += px(PANEL_X - 3, PANEL_Y - 3, pw + 6, 1, '#1d212a') + px(PANEL_X - 3, PANEL_Y + ph + 2, pw + 6, 1, G.lit);

  // --- luces naranjas por la orilla de la esfera ---
  for (let k = 0; k < 22; k++) {
    const ang = (k / 22) * Math.PI * 2;
    const x = Math.round(S_CX + Math.cos(ang) * (S_R - 4));
    const y = Math.round(S_CY + Math.sin(ang) * (S_R - 4));
    if (y < 14 || (x > PANEL_X - 6 && x < PANEL_X + pw + 6 && y > PANEL_Y - 6 && y < PANEL_Y + ph + 6)) continue;
    out += `<circle class="adv-halo" cx="${x + 1}" cy="${y + 1}" r="4" fill="url(#adv-orange)"/>`;
    out += px(x - 1, y - 1, 4, 4, G.out) + `<rect class="adv-light" style="--d:${(k % 3) * 0.4}s" x="${x}" y="${y}" width="2" height="2" fill="#ffb347"/>`;
  }

  // --- guirnalda con luces y moño rojo bajo el panel ---
  const gy = PANEL_Y + ph + 6;
  const lc = ['#e94b5b', '#e9b949', '#7fb2ff', '#ff7eb6'];
  for (let x = PANEL_X - 6, k = 0; x < PANEL_X + pw + 6; x += 2, k++) {
    const y = gy + Math.round(Math.sin(((x - PANEL_X + 6) / (pw + 12)) * Math.PI) * 3);
    out += px(x, y, 2, 2, k % 2 ? '#2f8a43' : '#1f6a37');
    if (k % 3 === 0) out += `<rect class="adv-light" style="--d:${(k % 4) * 0.3}s" x="${x}" y="${y - 1}" width="1" height="1" fill="${lc[k % 4]}"/>`;
  }
  const bow = [
    'xxx.....xxx',
    'xrrx...xrrx',
    'xrhrx.xrhrx',
    'xrrrrxrrrrx',
    'xrrrxkxrrrx',
    '.xxxxkxxxx.',
    '...xrkrx...',
    '..xrx.xrx..',
    '..xx...xx..',
  ];
  out += mapToRects(bow, S_CX - 5, gy - 1, { x: INK, r: '#e94b5b', h: '#ff9aa6', k: '#a8243a' });

  // --- plataforma de bloques ---
  out += px(0, 140, S_W, 16, G.out) + px(0, 141, S_W, 15, G.dark) + px(0, 141, S_W, 2, G.mid);
  for (let x = 2; x < S_W; x += 6) out += px(x, 139, 3, 2, G.mid) + px(x, 139, 1, 1, G.hi);
  for (let x = 4, k = 0; x < S_W; x += 11, k++) out += px(x, 146 + (k % 2) * 4, 6, 1, G.deep);
  for (const x of [8, 36, 84, 112]) out += `<circle class="adv-halo" cx="${x + 1}" cy="148" r="5" fill="url(#adv-orange)"/>` + px(x - 1, 146, 4, 4, INK) + px(x, 147, 2, 2, '#ffb347', ' class="adv-light"');

  // --- nosotros dos tomados de la mano, con corazón ---
  const person = (x, hair, long) => {
    let o = '';
    o += px(x, 124, 6, 6, INK) + px(x + 1, 125, 4, 4, '#e8b48a');                 // cara
    o += px(x, 122, 6, 3, hair) + (long ? px(x - 1, 124, 2, 7, hair) + px(x + 5, 124, 2, 7, hair) : '');
    o += px(x + 1, 126, 1, 1, INK) + px(x + 4, 126, 1, 1, INK) + px(x + 2, 128, 2, 1, '#c2457f');
    o += px(x - 1, 130, 8, 7, INK) + px(x, 131, 6, 5, '#f6ecdc') + px(x + 2, 132, 2, 2, '#d1495b'); // traje blanco
    o += px(x, 136, 6, 4, INK) + px(x + 1, 136, 1, 3, '#dbe9ff') + px(x + 4, 136, 1, 3, '#dbe9ff');
    return o;
  };
  out += person(48, '#4a3222', false) + person(64, '#6f3b1f', true) + px(54, 133, 10, 2, INK) + px(55, 133, 8, 1, '#e8b48a');
  const heart = ['.x.x.', 'xxxxx', '.xxx.', '..x..'];
  out += `<g class="adv-neon">${mapToRects(heart, 57, 115, { x: '#ff7eb6' })}</g>`;

  // --- robotito ---
  out += px(98, 124, 10, 16, INK) + px(99, 125, 8, 14, '#f6ecdc') + px(99, 125, 8, 4, '#7fb2ff') + px(101, 126, 2, 2, INK)
       + px(99, 131, 8, 1, '#2f6fed') + px(100, 133, 2, 3, '#2f6fed') + px(96, 129, 2, 9, INK) + px(108, 129, 2, 9, INK)
       + px(104, 126, 1, 1, '#e94b5b', ' class="adv-light"');

  // --- navecita estacionada ---
  out += px(6, 128, 24, 5, INK) + px(7, 129, 22, 3, '#f6ecdc') + px(7, 129, 22, 1, '#ffffff') + px(22, 129, 5, 2, '#7fb2ff')
       + px(10, 124, 3, 5, INK) + px(10, 132, 3, 5, INK) + px(4, 128, 3, 5, INK) + px(4, 129, 2, 3, '#e94b5b')
       + px(16, 133, 2, 7, INK);

  return `<svg class="adv-station" viewBox="0 0 ${S_W} ${S_H}" shape-rendering="crispEdges" aria-hidden="true">
      <defs><radialGradient id="adv-orange"><stop offset="0" stop-color="#ffb347" stop-opacity=".7"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs>
      ${out}</svg>`;
}

/* ---------- fondo: espacio con planetas y una navecita volando ---------- */
function sceneSvg() {
  const R = (x, y, w, h, f, extra = '') => px(x, y, w, h, f, extra);
  const sv = (cls, vb, body) => `<svg class="adv-sprite ${cls}" viewBox="${vb}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
  // planeta con anillo (arriba a la izquierda) y planeta azul grande (abajo a la derecha)
  const ringed = sv('adv-p-ring', '0 0 32 20', `
      <ellipse cx="16" cy="10" rx="15" ry="4" fill="none" stroke="#e9b949" stroke-width="1.5"/>
      <circle cx="16" cy="10" r="7" fill="#c98a5a" stroke="${INK}" stroke-width="1"/>
      <path d="M10 8 H22 M9 11 H23" stroke="#f0c88c" stroke-width="1"/>
      <path d="M2 11 Q16 16 30 9" stroke="#e9b949" stroke-width="1.5" fill="none"/>`);
  const blue = sv('adv-p-blue', '0 0 40 40', `
      <circle cx="20" cy="20" r="18" fill="#2f5bb8" stroke="${INK}" stroke-width="1"/>
      <path d="M5 14 Q20 10 35 15 M3 23 Q18 19 37 25 M7 31 Q20 28 33 32" stroke="#5b8ff5" stroke-width="2.5" fill="none"/>
      <circle cx="14" cy="13" r="6" fill="#bcd6ff" opacity=".25"/>`);
  const ship = sv('adv-ship', '0 0 26 12', `
      ${R(9, 4, 14, 4, INK)}${R(10, 5, 12, 2, '#c9cfdb')}${R(19, 5, 3, 1, '#7fb2ff')}${R(12, 1, 3, 4, INK)}${R(12, 8, 3, 3, INK)}
      ${R(3, 5, 6, 2, '#ffb347', ' class="adv-light"')}${R(0, 5, 3, 2, '#e94b5b')}`);
  return `<div class="adv-layer" data-depth=".18">${ringed}</div><div class="adv-layer" data-depth=".1">${blue}</div>${ship}`;
}

export async function initAdviento({ toast, audio, openCoupon, onSeason }) {
  const $ = (sel) => document.querySelector(sel);
  const root = $('#adviento-root');
  const [content] = await Promise.all([loadContent(), syncClock()]);
  const { year, byDay } = content;

  // Fondo del espacio + parallax al deslizar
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
    // Puertitas de la estación (una por día)
    const doors = DOORS.map(({ x, y }, i) => {
      const day = i + 1;
      const state = states[i];
      const info = byDay.get(day) || {};
      const key = `d${day}`;
      const locked = state === 'locked' || state === 'expired';
      const sparks = Array.from({ length: 8 }, (_, k) => `<i style="--k:${k}"></i>`).join('');
      return `
        <button type="button" class="adv-stop adv-door is-${state}${seen.has(key) ? ' is-in' : ''}" data-day="${day}" data-key="${key}"
                style="left:${(x / S_W) * 100}%;top:${(y / S_H) * 100}%;--n:${i}" aria-label="${escapeHtml(labelOf(state, day, info))}">
          <span class="adv-door-in" aria-hidden="true">${state === 'opened' ? escapeHtml(info.emoji || '⭐') : ''}</span>
          <span class="adv-door-leaf" aria-hidden="true"><b>${day}</b>${locked ? '<i class="adv-door-lock"></i>' : ''}</span>
          ${state === 'opened' ? `<span class="adv-door-tag" aria-hidden="true">${day}</span>` : ''}
          ${state === 'today' ? '<span class="adv-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i></span>' : ''}
          <span class="adv-shards" aria-hidden="true">${sparks}</span>
        </button>`;
    }).join('');

    root.innerHTML = `<div class="adv-tower">${stationSvg()}${doors}</div>`;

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
