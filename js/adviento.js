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

// Arte aprobado fijo; las 24 puertas y el HUD siguen siendo interactivos.
const STATION_ART = `${import.meta.env.BASE_URL}assets/adviento-galaxia-transparente.png`;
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

  // Estrellas fugaces decorativas: no interceptan las puertas ni requieren temporizadores.
  const meteors = document.createElement('div');
  meteors.className = 'adv-meteors';
  meteors.setAttribute('aria-hidden', 'true');
  meteors.innerHTML = Array.from({ length: 7 }, (_, i) => `<i style="--x:${12 + i * 14}%;--delay:${i * 1.7}s;--duration:${8 + i % 3}s"></i>`).join('');
  root.closest('.adv-world').appendChild(meteors);

  // Fondo del espacio + parallax al deslizar
  const sceneEl = $('#adviento-scene');
  if (sceneEl) sceneEl.innerHTML = '';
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
    const doors = Array.from({ length: DAYS }, (_, i) => {
      const day = i + 1;
      const state = states[i];
      const info = byDay.get(day) || {};
      const key = `d${day}`;
      const locked = state === 'locked' || state === 'expired';
      const sparks = Array.from({ length: 8 }, (_, k) => `<i style="--k:${k}"></i>`).join('');
      return `
        <button type="button" class="adv-stop adv-door is-${state}${seen.has(key) ? ' is-in' : ''}" data-day="${day}" data-key="${key}"
                style="--n:${i}" aria-label="${escapeHtml(labelOf(state, day, info))}">
          <span class="adv-door-in" aria-hidden="true">${state === 'opened' ? escapeHtml(info.emoji || '⭐') : ''}</span>
          <span class="adv-door-leaf" aria-hidden="true"><b>${day}</b>${locked ? '<i class="adv-door-lock"></i>' : ''}</span>
          ${state === 'opened' ? `<span class="adv-door-tag" aria-hidden="true">${day}</span>` : ''}
          ${state === 'today' ? '<span class="adv-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i></span>' : ''}
          <span class="adv-shards" aria-hidden="true">${sparks}</span>
        </button>`;
    }).join('');

    root.innerHTML = `<div class="adv-tower"><img class="adv-station-art" src="${STATION_ART}" width="1024" height="1536" alt="Estación espacial de bloques navideña y nuestra pareja de astronautas en pixel art" fetchpriority="high"><div class="adv-doors">${doors}</div></div>`;
    const today = states.indexOf("today");
    const available = today >= 0 ? today : states.indexOf("late");
    const action = $("#adviento-open-next");
    action.classList.remove('is-unwrapping');
    action.disabled = available < 0;
    action.dataset.day = available >= 0 ? String(available + 1) : "";
    action.textContent = available >= 0 ? "Abrir mi sorpresa" : opened === DAYS ? "¡Todas las sorpresas abiertas!" : "Vuelve por tu próxima sorpresa";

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
    const song = $('#adv-modal-song');
    let songUrl = null;
    try {
      const url = new URL(info.cancion?.url);
      if (url.protocol === 'https:' && url.hostname === 'open.spotify.com') songUrl = url.href;
    } catch { /* Este día no incluye una canción. */ }
    song.hidden = !songUrl;
    song.removeAttribute('href');
    if (songUrl) {
      song.href = songUrl;
      $('#adv-song-title').textContent = info.cancion.titulo || 'Tu canción';
      $('#adv-song-artist').textContent = info.cancion.artista || '';
    }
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

  function handleDoorClick(e) {
    const btn = e.target.closest('[data-day]');
    if (!btn || !btn.dataset.day) return;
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
  }

  root.addEventListener('click', handleDoorClick);
  $('#adviento-open-next').addEventListener('click', handleDoorClick);
  security.onChange(render);
  // Si la app queda abierta, a medianoche aparece la puerta nueva
  setInterval(render, 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncClock().then(render); });

  render();
  return { render };
}
