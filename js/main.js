/* Samaruc Tattoo · demo de landing
   Interacción general. Cada bloque es independiente: si uno falla, el resto sigue funcionando. */
import { reduced, finePointer, hasGsap, qs, qsa, clamp, trapFocus } from './env.js';
import { initScroll, onScroll, onRefresh, lockScroll, unlockScroll } from './scroll.js';
import { initHero } from './hero.js';
import { initLookbook } from './lookbook.js';
import { initBooking } from './booking.js';
import { initHours } from './hours.js';

const root = document.documentElement;
const motion = !reduced;

function safe(fn) {
  try {
    const r = fn();
    if (r && typeof r.catch === 'function') r.catch((err) => console.error(err));
  } catch (err) {
    console.error(err);
  }
}

if (motion) root.classList.add('anim');
if (finePointer) root.classList.add('has-cursor');

safe(initScroll);
safe(initNav);
safe(initMenu);
safe(initHero);
safe(initWorlds);
safe(initReveals);
safe(initManifesto);
safe(initLookbook);
safe(initCounters);
safe(initProcess);
safe(initReviews);
safe(initBooking);
safe(initFaq);
safe(initHours);
safe(initMapLazy);
safe(initFinal);
safe(initFooter);
safe(initFab);
safe(initCursor);
safe(initMagnetic);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => safe(initLineReveals));
else safe(initLineReveals);

/* ---------- Navegación: se oculta al bajar, vuelve al subir y toma el color de la sección ---------- */
function initNav() {
  const nav = qs('#nav');
  if (!nav) return;
  const sections = qsa('main > section[data-theme], body > footer[data-theme]');
  let tops = [];
  const measure = () => {
    tops = sections.map((s) => s.getBoundingClientRect().top + window.scrollY);
  };
  measure();
  onRefresh(measure);

  let solid = false;
  let hidden = false;
  let theme = nav.dataset.theme;
  onScroll((y, dir) => {
    const s = y > 20;
    if (s !== solid) {
      solid = s;
      nav.classList.toggle('is-solid', s);
    }
    if (dir !== 0 && !root.classList.contains('is-locked')) {
      const h = dir > 0 && y > 200;
      if (h !== hidden) {
        hidden = h;
        nav.classList.toggle('is-hidden', h);
      }
    }
    const probe = y + nav.offsetHeight * 0.5;
    let t = 'light';
    for (let i = 0; i < sections.length; i++) if (tops[i] <= probe) t = sections[i].dataset.theme;
    if (t !== theme) {
      theme = t;
      nav.dataset.theme = t;
    }
  });
  nav.addEventListener('focusin', () => {
    hidden = false;
    nav.classList.remove('is-hidden');
  });
}

/* ---------- Menú móvil a pantalla completa ---------- */
function initMenu() {
  const btn = qs('.nav__menu-btn');
  const menu = qs('#menu');
  if (!btn || !menu) return;
  const close = qs('.menu__close', menu);
  const outside = qsa('#nav, main, body > footer, .fab');
  let lastFocus = null;
  let hideTimer = 0;

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      hide(true);
    } else if (e.key === 'Tab') {
      trapFocus(e, menu);
    }
  }
  function open() {
    clearTimeout(hideTimer);
    lastFocus = document.activeElement;
    menu.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
    btn.setAttribute('aria-expanded', 'true');
    outside.forEach((el) => el.setAttribute('inert', ''));
    lockScroll();
    document.addEventListener('keydown', onKey);
    const first = qs('.menu__list a', menu);
    if (first) first.focus({ preventScroll: true });
  }
  function hide(restoreFocus) {
    menu.classList.remove('is-open');
    btn.setAttribute('aria-expanded', 'false');
    outside.forEach((el) => el.removeAttribute('inert'));
    unlockScroll();
    document.removeEventListener('keydown', onKey);
    hideTimer = setTimeout(() => {
      menu.hidden = true;
    }, reduced ? 0 : 420);
    if (restoreFocus && lastFocus) lastFocus.focus({ preventScroll: true });
  }
  btn.addEventListener('click', open);
  close.addEventListener('click', () => hide(true));
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a[href^="#"]')) hide(false);
  });
}

/* ---------- Dos mundos: el panel señalado se abre (escritorio) ---------- */
function initWorlds() {
  const sec = qs('.worlds');
  if (!sec) return;
  const set = (w) => {
    sec.classList.toggle('is-tinta', w === 'tinta');
    sec.classList.toggle('is-metal', w === 'metal');
  };
  qsa('.world', sec).forEach((a) => {
    a.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') set(a.dataset.world);
    });
    a.addEventListener('focus', () => set(a.dataset.world));
  });
  sec.addEventListener('pointerleave', () => set(null));
  sec.addEventListener('focusout', (e) => {
    if (!sec.contains(e.relatedTarget)) set(null);
  });
}

/* ---------- Revelado de imágenes (clip-path + zoom 1,08 → 1) ---------- */
function initReveals() {
  const els = qsa('.reveal-img');
  if (!motion) {
    els.forEach((el) => el.classList.add('is-in'));
    return;
  }
  /* Sin IntersectionObserver a propósito: el elemento empieza recortado del todo (clip-path) y Chrome
     lo da por invisible, así que el observador no avisaría nunca. Se mira su posición al hacer scroll. */
  /* Por el mismo motivo, la carga diferida del navegador no pediría la foto hasta que se abre el recorte:
     se pide antes (a unas dos pantallas) y el revelado espera a que esté lista, para no destapar una caja vacía. */
  let pending = els.slice();
  let queued = false;
  const primed = new WeakSet();
  const reveal = (el) => {
    const img = el.querySelector('img');
    if (!img || (img.complete && img.naturalWidth)) return el.classList.add('is-in');
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      el.classList.add('is-in');
    };
    img.addEventListener('load', go, { once: true });
    img.addEventListener('error', go, { once: true });
    setTimeout(go, 1500);
  };
  const check = () => {
    queued = false;
    const vh = window.innerHeight;
    pending = pending.filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0) return true;
      if (!primed.has(el) && r.top < vh * 2.2) {
        primed.add(el);
        el.querySelectorAll('img[loading="lazy"]').forEach((img) => {
          img.loading = 'eager';
        });
      }
      if (r.top < vh * 0.92 && r.bottom > 0) {
        reveal(el);
        return false;
      }
      return true;
    });
  };
  const schedule = () => {
    if (!queued && pending.length) {
      queued = true;
      requestAnimationFrame(check);
    }
  };
  onScroll(schedule);
  onRefresh(schedule);
  window.addEventListener('resize', schedule);
}

/* ---------- Titulares que entran línea a línea (máscara + desplazamiento) ---------- */
function initLineReveals() {
  if (!motion || !hasGsap() || !window.SplitText) return;
  const { gsap, SplitText } = window;
  gsap.registerPlugin(SplitText);
  qsa('.reveal-lines').forEach((el) => {
    SplitText.create(el, {
      type: 'lines',
      mask: 'lines',
      linesClass: 'rl',
      autoSplit: true,
      onSplit(self) {
        return gsap.from(self.lines, {
          yPercent: 115,
          duration: 1.2,
          ease: 'expo.out',
          stagger: 0.08,
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        });
      },
    });
  });
}

/* ---------- Manifiesto: las palabras se encienden con el scroll ---------- */
function initManifesto() {
  const p = qs('[data-words]');
  if (!p || !motion || !hasGsap()) return;
  const words = p.textContent.trim().split(/\s+/);
  p.textContent = '';
  words.forEach((w, i) => {
    const span = document.createElement('span');
    span.className = 'w';
    span.textContent = w;
    p.appendChild(span);
    if (i < words.length - 1) p.appendChild(document.createTextNode(' '));
  });
  window.gsap.to(qsa('.w', p), {
    opacity: 1,
    ease: 'none',
    stagger: 0.12,
    scrollTrigger: { trigger: p, start: 'top 80%', end: 'bottom 45%', scrub: 0.6 },
  });
}

/* ---------- Contadores (+20, 4,9) ---------- */
function initCounters() {
  const els = qsa('[data-count-to]');
  if (!motion || !('IntersectionObserver' in window)) return;
  els.forEach((el) => {
    const to = parseFloat(el.dataset.countTo);
    const dec = parseInt(el.dataset.decimals || '0', 10);
    const pre = el.dataset.prefix || '';
    const fmt = (v) => pre + v.toFixed(dec).replace('.', ',');
    const io = new IntersectionObserver(
      ([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const dur = 1600;
        el.textContent = fmt(0);
        const tick = (now) => {
          const t = clamp((now - t0) / dur);
          const e = 1 - Math.pow(1 - t, 4);
          el.textContent = fmt(to * e);
          if (t < 1) requestAnimationFrame(tick);
          else el.textContent = fmt(to);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.6 }
    );
    io.observe(el);
  });
}

/* ---------- Cómo trabajamos: la tarjeta de debajo se hunde al apilar la siguiente ---------- */
function initProcess() {
  if (!motion || !hasGsap()) return;
  const cards = qsa('.pcard');
  cards.forEach((card, i) => {
    const next = cards[i + 1];
    if (!next) return;
    window.gsap.to(qs('.pcard__inner', card), {
      scale: 0.92,
      '--shade': 0.24,
      ease: 'none',
      scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 25%', scrub: true },
    });
  });
}

/* ---------- Opiniones: dos filas en sentidos opuestos; se paran con el dedo, el ratón o el botón ---------- */
function initReviews() {
  const sec = qs('.reviews');
  if (!sec) return;
  const toggle = qs('.reviews__toggle', sec);
  if (!motion) {
    if (toggle) toggle.hidden = true;
    return;
  }
  qsa('.rrow', sec).forEach((row) => {
    const track = qs('.rrow__track', row);
    Array.from(track.children).forEach((li) => {
      const c = li.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      track.appendChild(c);
    });
    const half = track.scrollWidth / 2;
    row.style.setProperty('--dur', Math.round(half / 30) + 's');
    row.classList.add('is-animated');
    let t = 0;
    row.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      clearTimeout(t);
      row.classList.add('is-held');
    });
    const release = (e) => {
      if (e.pointerType === 'mouse') return;
      clearTimeout(t);
      t = setTimeout(() => row.classList.remove('is-held'), 2200);
    };
    row.addEventListener('pointerup', release);
    row.addEventListener('pointercancel', release);
  });
  if (toggle) {
    toggle.addEventListener('click', () => {
      const paused = sec.classList.toggle('is-paused');
      toggle.setAttribute('aria-pressed', String(paused));
      toggle.textContent = paused ? 'Reanudar' : 'Pausar';
    });
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => sec.classList.toggle('is-offscreen', !en.isIntersecting)).observe(sec);
  }
}

/* ---------- Preguntas: solo una abierta a la vez ---------- */
function initFaq() {
  const items = qsa('.qa');
  items.forEach((d) =>
    d.addEventListener('toggle', () => {
      if (d.open) items.forEach((o) => o !== d && (o.open = false));
    })
  );
}

/* ---------- Mapa 3D: se carga solo cuando se acerca a la pantalla ---------- */
function initMapLazy() {
  const el = qs('#mapa');
  if (!el) return;
  const load = () => import('./map.js').then((m) => m.initMap(el)).catch((err) => console.warn('Mapa no disponible', err));
  if (!('IntersectionObserver' in window)) return load();
  const io = new IntersectionObserver(
    ([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      load();
    },
    { rootMargin: '700px 0px' }
  );
  io.observe(el);
}

/* ---------- CTA final: parallax suave de la foto ---------- */
function initFinal() {
  if (!motion || !hasGsap()) return;
  window.gsap.fromTo(
    '.final__media',
    { yPercent: -7 },
    { yPercent: 7, ease: 'none', scrollTrigger: { trigger: '.final', start: 'top bottom', end: 'bottom top', scrub: true } }
  );
}

/* ---------- Footer: «SAMARUC» se ensancha con el eje de anchura al entrar; el emblema gira como una moneda ---------- */
function initFooter() {
  const coin = qs('.coin');
  if (coin) coin.addEventListener('click', () => coin.classList.toggle('is-flipped'));
  const word = qs('.footer__word span');
  if (!word || !motion || !hasGsap()) return;
  window.gsap.fromTo(
    word,
    { '--w': '50%' },
    { '--w': '100%', ease: 'none', scrollTrigger: { trigger: '.footer__word', start: 'top bottom', end: 'bottom bottom', scrub: 0.4 } }
  );
}

/* ---------- Botón flotante «Pide cita» (móvil), después del hero ---------- */
function initFab() {
  const fab = qs('.fab');
  const hero = qs('.hero');
  if (!fab || !hero) return;
  let heroEnd = 0;
  const measure = () => {
    heroEnd = hero.getBoundingClientRect().bottom + window.scrollY - window.innerHeight * 0.6;
  };
  measure();
  onRefresh(measure);
  const blocking = new Set();
  let shown = false;
  const update = (y) => {
    const s = y > heroEnd && blocking.size === 0;
    if (s !== shown) {
      shown = s;
      fab.classList.toggle('is-visible', s);
    }
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? blocking.add(en.target) : blocking.delete(en.target)));
      update(window.scrollY);
    });
    qsa('#cita, .final, body > footer').forEach((el) => io.observe(el));
    // También se aparta cuando otro botón de la página pasa por la franja de abajo, para no taparlo
    const band = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => (en.isIntersecting ? blocking.add(en.target) : blocking.delete(en.target)));
        update(window.scrollY);
      },
      { rootMargin: '-80% 0px 0px 0px' }
    );
    qsa('main .btn').forEach((el) => band.observe(el));
  }
  onScroll(update);
}

/* ---------- Cursor propio (solo ratón) ---------- */
function initCursor() {
  if (!finePointer) return;
  const c = qs('.cursor');
  if (!c) return;
  let x = -200, y = -200, cx = x, cy = y, raf = 0, visible = false;
  c.classList.add('is-hidden');
  const tick = () => {
    raf = 0;
    const k = reduced ? 1 : 0.24;
    cx += (x - cx) * k;
    cy += (y - cy) * k;
    c.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    if (Math.abs(x - cx) > 0.2 || Math.abs(y - cy) > 0.2) raf = requestAnimationFrame(tick);
  };
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX;
      y = e.clientY;
      if (!visible) {
        visible = true;
        cx = x;
        cy = y;
        c.classList.remove('is-hidden');
      }
      if (!raf) raf = requestAnimationFrame(tick);
    },
    { passive: true }
  );
  document.documentElement.addEventListener('mouseleave', () => {
    visible = false;
    c.classList.add('is-hidden');
  });
  let state = '';
  document.addEventListener('pointerover', (e) => {
    const t = e.target;
    let s = '';
    if (t.closest('.work__btn')) s = 'is-view';
    else if (t.closest('a, button, label, summary, input, .zone')) s = 'is-link';
    else if (t.closest('.world, .pgallery__item, .sgallery__item, .frame, .hero__stage')) s = 'is-media';
    if (s !== state) {
      if (state) c.classList.remove(state);
      if (s) c.classList.add(s);
      state = s;
    }
  });
}

/* ---------- Botones magnéticos (solo ratón) ---------- */
function initMagnetic() {
  if (!finePointer || reduced) return;
  qsa('.magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.2;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.3;
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transform = '';
    });
  });
}
