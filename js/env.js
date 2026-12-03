/* Capacidades del dispositivo y utilidades pequeñas que comparten todos los módulos. */

const mq = (q) => window.matchMedia(q);
const ua = navigator.userAgent;

export const isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const reduced = mq('(prefers-reduced-motion: reduce)').matches;
export const finePointer = mq('(hover: hover) and (pointer: fine)').matches;
export const desktopMQ = mq('(min-width: 1024px)');
export const params = new URLSearchParams(location.search);

const cores = navigator.hardwareConcurrency || 8;
const memory = navigator.deviceMemory || 8;

/* Dispositivos lentos: ≤ 4 núcleos o ≤ 4 GB de memoria.
   En iOS y iPadOS no se aplica: Safari informa siempre de 2 núcleos (límite de WebKit), así que la regla
   mandaría el efecto ligero a todos los iPhone. Allí se decide por WebGL y por el control de FPS en marcha. */
export const lowEnd = !isIOS && (cores <= 4 || memory <= 4);
/* Móviles modestos: se dibuja el hero a resolución 1x. */
export const modest = lowEnd || (!isIOS && !finePointer && (cores <= 6 || memory <= 6));

export const hasGsap = () => !!(window.gsap && window.ScrollTrigger);

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const qs = (sel, el = document) => el.querySelector(sel);
export const qsa = (sel, el = document) => Array.from(el.querySelectorAll(sel));

export function debounce(fn, ms = 150) {
  let t = 0;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function onIdle(fn, timeout = 1500) {
  if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout });
  else setTimeout(fn, 200);
}

export function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Mantiene el foco del teclado dentro de un diálogo. */
export function trapFocus(e, container) {
  const focusables = qsa('a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])', container)
    .filter((el) => el.getClientRects().length > 0 && !el.closest('[hidden]'));
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
    e.preventDefault();
    first.focus();
  }
}

/* Aviso breve en pantalla (mensaje copiado, etc.). */
let toastTimer = 0;
export function toast(text) {
  const el = qs('#toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
}
