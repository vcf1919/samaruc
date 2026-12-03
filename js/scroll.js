/* Scroll: Lenis (suave con rueda; táctil nativo) sincronizado con GSAP ScrollTrigger.
   Si las librerías no cargan, todo sigue funcionando con el scroll nativo. */
import { reduced, hasGsap, debounce } from './env.js';

let lenis = null;
let lastY = window.scrollY;
const scrollSubs = new Set();
const refreshSubs = new Set();

function emit() {
  const y = window.scrollY;
  const dir = y > lastY ? 1 : y < lastY ? -1 : 0;
  lastY = y;
  scrollSubs.forEach((fn) => fn(y, dir));
}

export function initScroll() {
  const gsap = window.gsap;
  const ST = window.ScrollTrigger;
  if (hasGsap()) gsap.registerPlugin(ST);

  if (!reduced && window.Lenis) {
    try {
      lenis = new window.Lenis({ lerp: 0.11, smoothWheel: true, syncTouch: false, autoRaf: !hasGsap() });
      lenis.on('scroll', () => {
        if (ST) ST.update();
        emit();
      });
      if (hasGsap()) {
        gsap.ticker.add((t) => lenis.raf(t * 1000));
        gsap.ticker.lagSmoothing(0);
      }
    } catch (e) {
      lenis = null;
    }
  }
  if (!lenis) window.addEventListener('scroll', emit, { passive: true });

  // Recalcular medidas cuando cambia el tamaño de la ventana o del documento
  const doRefresh = debounce(() => refresh(), 120);
  window.addEventListener('resize', doRefresh);
  if ('ResizeObserver' in window) new ResizeObserver(doRefresh).observe(document.body);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => refresh());
  window.addEventListener('load', () => refresh());

  // Enlaces internos con desplazamiento suave y foco en el destino
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const target = document.getElementById(id.slice(1));
    if (!target) return;
    e.preventDefault();
    scrollToEl(target);
    if (history.replaceState) history.replaceState(null, '', id === '#top' ? location.pathname + location.search : id);
    focusTarget(target);
  });
}

function focusTarget(target) {
  const focusEl = target.matches('section, main, footer, header') ? (target.querySelector('h2, h1') || target) : target;
  if (!focusEl.hasAttribute('tabindex')) focusEl.setAttribute('tabindex', '-1');
  focusEl.focus({ preventScroll: true });
}

export function scrollToEl(el, offset = 0) {
  const top = el.id === 'top' ? 0 : el.getBoundingClientRect().top + window.scrollY + offset;
  scrollToY(top);
}

export function scrollToY(y, immediate = false) {
  if (lenis) lenis.scrollTo(y, { duration: immediate ? 0 : 1.35, immediate, easing: (t) => 1 - Math.pow(1 - t, 4), force: true });
  else window.scrollTo({ top: y, behavior: reduced || immediate ? 'auto' : 'smooth' });
}

export function onScroll(fn) {
  scrollSubs.add(fn);
  fn(window.scrollY, 0);
  return () => scrollSubs.delete(fn);
}

export function onRefresh(fn) {
  refreshSubs.add(fn);
  return () => refreshSubs.delete(fn);
}

export function refresh() {
  refreshSubs.forEach((fn) => fn());
  if (hasGsap()) window.ScrollTrigger.refresh();
  emit();
}

export function lockScroll() {
  document.documentElement.classList.add('is-locked');
  if (lenis) lenis.stop();
}

export function unlockScroll() {
  document.documentElement.classList.remove('is-locked');
  if (lenis) lenis.start();
}

export const getLenis = () => lenis;
