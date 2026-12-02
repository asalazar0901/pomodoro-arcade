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
   Cuadrícula de 24 regalitos. Al deslizar, los regalos van apareciendo
   con animación (uno tras otro).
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

export async function initAdviento({ toast, audio, openCoupon, onSeason }) {
  const $ = (sel) => document.querySelector(sel);
  const root = $('#adviento-root');
  const [content] = await Promise.all([loadContent(), syncClock()]);
  const { year, byDay } = content;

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

    root.innerHTML = `
      ${states.map((state, i) => {
        const day = i + 1;
        const info = byDay.get(day) || {};
        const label = {
          locked: `Día ${day}, bloqueado hasta el ${day} de diciembre`,
          today: `Día ${day}, ¡se abre hoy!`,
          late: `Día ${day}, disponible`,
          opened: `Día ${day}, abierto: ${info.titulo || ''}`,
          expired: `Día ${day}, ya cerró`,
        }[state];
        const inside = state === 'opened' ? escapeHtml(info.emoji || '⭐') : '';
        const key = `l${day}`;
        return `
          <button type="button" class="adv-stop is-${state}${day === DAYS ? ' is-final' : ''}${seen.has(key) ? ' is-in' : ''}" data-day="${day}" data-key="${key}"
                  style="--n:${i}" aria-label="${escapeHtml(label)}">
            <span class="adv-gift">
              ${giftSvg(i, { locked: state === 'locked' || state === 'expired' })}
              ${inside ? `<span class="adv-inside">${inside}</span>` : ''}
            </span>
            <span class="adv-num"><span>${day}</span></span>
            ${state === 'opened' ? '<span class="adv-star" aria-hidden="true">★</span>' : ''}
            ${state === 'today' ? '<span class="adv-tag" aria-hidden="true">¡HOY!</span><span class="adv-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i></span>' : ''}
            ${state === 'late' ? '<span class="adv-tag is-late" aria-hidden="true">¡ÁBREME!</span>' : ''}
          </button>`;
      }).join('')}`;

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
