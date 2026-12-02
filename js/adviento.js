/* =====================================================================
   adviento.js — Pestaña "🎄 Adviento": calendario de adviento.
   El contenido (notas y premios de cada día) está en
   public/contenido/adviento.js y se edita desde GitHub.

   - Cada puerta (nivel del mapa) se abre solo a partir de su fecha.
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
   Mapa de niveles: un camino nevado que baja en curvas con 24 regalitos.
   Al deslizar hacia abajo, el camino se va "dibujando" y los regalos y
   adornos (Navidad, love y Star Wars) aparecen con animación.
   ===================================================================== */
// Posición horizontal (%) de cada regalo: dibuja las curvas del camino.
const PATH_X = [50, 72, 80, 64, 38, 22, 26, 48, 72, 80, 64, 40, 22, 24, 46, 70, 80, 68, 44, 24, 24, 42, 62, 50];
// Adornos que salen al lado del camino (uno por nivel, en el lado libre)
const DECOR = ['🎄', '💖', '⭐', '⛄', '💌', '🚀', '🍬', '💕', '🌟', '🎅', '🪐', '💗', '🔔', '🐸', '🧸', '💫', '🦌', '💞', '🍪', '🌠', '🎀', '💘', '❄️', '🏠'];
const DECOR_TITLES = { '🐸': 'Grogu', '🚀': 'Halcón Milenario (más o menos)', '🪐': 'Una galaxia muy, muy lejana' };
const PAPER = ['blue', 'pink', 'brown'];

function premioLabel(p) {
  if (p?.tipo === 'tickets') return `+${Number(p.cantidad) || 0} 🎟️`;
  if (p?.tipo === 'cupon') return 'Cupón 🎫';
  return '';
}

/** Camino suave (curvas) que pasa por el centro de cada regalo. Coordenadas: x 0-100, y 0-DAYS*100. */
function roadPath() {
  const pts = PATH_X.map((x, i) => [x, i * 100 + 50]);
  let d = `M ${pts[0][0]} 0 L ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    d += ` C ${x0} ${y0 + 50}, ${x1} ${y1 - 50}, ${x1} ${y1}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L ${last[0]} ${DAYS * 100}`;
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
    const d = now();
    // El ingeniero se para junto al nivel de hoy (o en el 1 si aún no es diciembre)
    const standIdx = d.getFullYear() === year && d.getMonth() === 11 ? Math.min(d.getDate(), DAYS) - 1 : 0;
    const seen = new Set([...root.querySelectorAll('.is-in')].map((el) => el.dataset.key));

    $('#adviento-count').textContent = left > 0 ? `Faltan ${left} día${left === 1 ? '' : 's'} para Navidad` : left === 0 ? '¡Feliz Navidad!' : 'Navidad ya pasó… ¡pero los regalos siguen aquí!';
    $('#adviento-progress').textContent = `${opened}/${DAYS} regalitos abiertos${pending ? ` · ${pending} esperándote` : ''}`;
    $('#adviento-bar').style.width = `${(opened / DAYS) * 100}%`;

    const road = roadPath();
    root.style.setProperty('--days', DAYS);
    root.innerHTML = `
      <svg class="adv-road" viewBox="0 0 100 ${DAYS * 100}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <mask id="adv-road-mask" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="${DAYS * 100 + 20}">
            <path class="adv-road-reveal" d="${road}" pathLength="1" />
          </mask>
        </defs>
        <path class="adv-road-ghost" d="${road}" />
        <g mask="url(#adv-road-mask)">
          <path class="adv-road-edge" d="${road}" />
          <path class="adv-road-fill" d="${road}" />
          <path class="adv-road-dash" d="${road}" />
        </g>
      </svg>
      ${states.map((state, i) => {
        const day = i + 1;
        const info = byDay.get(day) || {};
        const x = PATH_X[i];
        const decor = DECOR[i % DECOR.length];
        const decorX = x >= 50 ? Math.max(8, x - 44) : Math.min(92, x + 44);
        const label = {
          locked: `Día ${day}, bloqueado hasta el ${day} de diciembre`,
          today: `Día ${day}, ¡se abre hoy!`,
          late: `Día ${day}, disponible`,
          opened: `Día ${day}, abierto: ${info.titulo || ''}`,
          expired: `Día ${day}, ya cerró`,
        }[state];
        const inside = state === 'opened' ? escapeHtml(info.emoji || '⭐') : '';
        const key = `l${day}`;
        const dkey = `d${day}`;
        return `
          <span class="adv-decor${seen.has(dkey) ? ' is-in' : ''}${decorX < x ? ' from-left' : ' from-right'}" data-key="${dkey}"
                style="--x:${decorX}%;--y:${i * 100 + 50};--n:${i}" aria-hidden="true" title="${escapeHtml(DECOR_TITLES[decor] || '')}">${decor}</span>
          <button type="button" class="adv-stop is-${state}${day === DAYS ? ' is-final' : ''}${seen.has(key) ? ' is-in' : ''}" data-day="${day}" data-key="${key}"
                  style="--x:${x}%;--y:${i * 100 + 50}" aria-label="${escapeHtml(label)}">
            <span class="adv-gift paper-${PAPER[i % PAPER.length]}">
              <span class="adv-lid"></span>
              <span class="adv-box">${inside ? `<span class="adv-inside">${inside}</span>` : ''}</span>
            </span>
            <span class="adv-num">${day}</span>
            ${state === 'locked' || state === 'expired' ? '<span class="adv-lock" aria-hidden="true">🔒</span>' : ''}
            ${state === 'opened' ? '<span class="adv-star" aria-hidden="true">★</span>' : ''}
            ${state === 'today' ? '<span class="adv-tag" aria-hidden="true">¡HOY!</span><span class="adv-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i></span>' : ''}
            ${state === 'late' ? '<span class="adv-tag is-late" aria-hidden="true">¡ÁBREME!</span>' : ''}
            ${i === standIdx ? `<span class="adv-hero${x >= 50 ? ' on-left' : ''}" aria-hidden="true"></span>` : ''}
          </button>`;
      }).join('')}
      <p class="adv-ending" style="--y:${DAYS * 100}">Que la Fuerza (y mi amor) te acompañe ✨</p>`;

    // Puntito en la pestaña cuando hay algo por abrir
    $('#adviento-dot').hidden = pending === 0;
    onSeason?.(inSeason(year) || security.unlocked);
    watchScroll();
  }

  /* ---------- animaciones al deslizar ---------- */
  function watchScroll() {
    const items = root.querySelectorAll('.adv-stop, .adv-decor');
    if (!('IntersectionObserver' in window)) { items.forEach((el) => el.classList.add('is-in')); return; }
    observer?.disconnect();
    observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); observer.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.2 });
    items.forEach((el) => { if (!el.classList.contains('is-in')) observer.observe(el); });
    updateRoad();
  }
  // El camino se dibuja según cuánto has bajado
  let roadMax = 0;
  function updateRoad() {
    const reveal = root.querySelector('.adv-road-reveal');
    if (!reveal) return;
    const box = root.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, (window.innerHeight * 0.85 - box.top) / box.height));
    roadMax = Math.max(roadMax, progress);
    reveal.style.strokeDashoffset = String(1 - roadMax);
  }
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking || root.closest('.view:not(.is-active)')) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; updateRoad(); });
  }, { passive: true });
  document.querySelector('[data-view="adviento"]')?.addEventListener('click', () => requestAnimationFrame(() => { roadMax = 0; root.innerHTML = ''; render(); }));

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
