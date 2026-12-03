/* Trabajos: lookbook que se rellena desde data/trabajos.json
   - Escritorio: scroll horizontal fijado (sticky + transform del carril).
   - Móvil: carrusel con snap y arrastre nativo.
   - Cerca del centro, cada pieza pasa de gris y algo desenfocada a color nítido (sutil).
   - Visor a pantalla completa: flechas, Escape, deslizar para cambiar, deslizar hacia abajo para cerrar,
     doble toque para ampliar. */
import { reduced, finePointer, desktopMQ, clamp, qs, qsa, escapeHTML, trapFocus } from './env.js';
import { onScroll, onRefresh, lockScroll, unlockScroll, refresh } from './scroll.js';

const WIDTHS = [480, 800, 1200, 1600];
const SIZES = ['a', 'b', 'c', 'd'];
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const caption = (t) => `Nº ${t.numero} — ${t.titulo} · ${t.estilo} · ${t.zona}`;

export async function initLookbook() {
  const sec = qs('#trabajos');
  const track = qs('#works-track');
  if (!sec || !track) return;

  let data = [];
  try {
    const res = await fetch(track.dataset.src);
    if (!res.ok) throw new Error(String(res.status));
    data = (await res.json()).trabajos || [];
  } catch (err) {
    console.warn('No se pudo cargar data/trabajos.json', err);
    return; // se queda la pieza de respaldo
  }
  if (!data.length) return;

  /* ---------- Render ---------- */
  const srcset = (f) => WIDTHS.map((w) => `img/${f}-${w}.webp ${w}w`).join(', ');
  const sizes = '(min-width: 1024px) 44vh, 78vw';
  track.innerHTML =
    data
      .map((t, i) => {
        const file = escapeHTML(t.archivo);
        const gray = reduced
          ? ''
          : `<img class="work__gray" src="img/${file}-800.webp" srcset="${srcset(file)}" sizes="${sizes}" alt="" aria-hidden="true" loading="lazy" decoding="async" draggable="false">`;
        return `<li class="work" data-i="${i}">
  <button class="work__btn" type="button" aria-label="Ampliar ${escapeHTML(caption(t))}">
    <span class="work__frame">${gray}<img class="work__color" src="img/${file}-800.webp" srcset="${srcset(file)}" sizes="${sizes}" alt="${escapeHTML(t.alt)}" loading="lazy" decoding="async" draggable="false"></span>
    <span class="work__cap"><b>Nº ${escapeHTML(t.numero)} — ${escapeHTML(t.titulo)}</b> · ${escapeHTML(t.estilo)} · ${escapeHTML(t.zona)}</span>
  </button>
</li>`;
      })
      .join('') +
    `<li class="work__end"><p>La siguiente puede ser la tuya<span class="dot">.</span></p><a class="btn btn--primary" href="#cita">Pide tu cita</a></li>`;

  const items = qsa('.work', track).map((li, i) => ({ li, t: data[i], color: qs('.work__color', li), x: 0, w: 0, f: -1 }));
  let visible = items.slice();

  /* ---------- Filtros ---------- */
  const chips = qsa('.filters .chip', sec);
  const countEl = qs('.works__count', sec);
  const matches = (t, f) => f === 'todo' || (f === 'color' ? t.color === 'color' : (t.estilos || []).includes(f));
  function applyFilter(f) {
    visible = [];
    items.forEach((it) => {
      const on = matches(it.t, f);
      it.li.classList.toggle('is-hidden', !on);
      if (on) visible.push(it);
    });
    visible.forEach((it, i) => {
      SIZES.forEach((s) => it.li.classList.remove('work--' + s));
      it.li.classList.add('work--' + SIZES[i % SIZES.length]);
    });
    if (countEl) countEl.textContent = `${visible.length} ${visible.length === 1 ? 'pieza' : 'piezas'}`;
  }
  applyFilter('todo');
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      if (chip.classList.contains('is-active')) return;
      chips.forEach((c) => {
        const on = c === chip;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-pressed', String(on));
      });
      const go = () => {
        applyFilter(chip.dataset.filter);
        track.scrollLeft = 0;
        refresh();
        requestAnimationFrame(() => track.classList.remove('is-switching'));
      };
      if (reduced) return go();
      track.classList.add('is-switching');
      setTimeout(go, 260);
    })
  );

  /* ---------- Escritorio: carril fijado; móvil: scroll nativo ---------- */
  const viewport = qs('.works__viewport', sec);
  let pinned = false;
  let distance = 0;
  let secTop = 0;
  let secBottom = 0;
  let progress = -1;

  function layout() {
    const want = desktopMQ.matches && !reduced;
    if (want !== pinned) {
      pinned = want;
      sec.classList.toggle('is-pinned', pinned);
      track.style.transform = '';
      progress = -1;
    }
    sec.style.height = '';
    distance = 0;
    if (pinned) {
      const last = track.lastElementChild;
      const padR = parseFloat(getComputedStyle(track).paddingRight) || 0;
      distance = Math.max(0, last.offsetLeft + last.offsetWidth + padR - viewport.clientWidth);
      sec.style.height = `${Math.round(window.innerHeight + distance)}px`;
    }
    const r = sec.getBoundingClientRect();
    secTop = r.top + window.scrollY;
    secBottom = secTop + r.height;
    items.forEach((it) => {
      it.x = it.li.offsetLeft;
      it.w = it.li.offsetWidth;
    });
    update(window.scrollY, true);
  }

  function update(y, force) {
    if (!force && (y + window.innerHeight < secTop - 200 || y > secBottom + 200)) return;
    if (pinned) {
      const p = clamp((y - secTop) / Math.max(1, distance));
      if (p !== progress || force) {
        progress = p;
        track.style.transform = `translate3d(${(-p * distance).toFixed(1)}px, 0, 0)`;
      }
    }
    proximity();
  }

  function proximity() {
    if (reduced) return;
    const off = pinned ? Math.max(0, progress) * distance : track.scrollLeft;
    const cx = window.innerWidth / 2;
    const span = window.innerWidth * (pinned ? 0.5 : 0.62);
    for (const it of visible) {
      const c = it.x + it.w / 2 - off;
      const f = 1 - smooth(0.16, 1, Math.abs(c - cx) / span);
      if (Math.abs(f - it.f) > 0.008) {
        it.f = f;
        it.color.style.opacity = f.toFixed(3);
      }
    }
  }

  let ticking = false;
  track.addEventListener(
    'scroll',
    () => {
      if (pinned || ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        proximity();
      });
    },
    { passive: true }
  );

  onRefresh(layout);
  onScroll((y) => update(y, false));
  layout();
  refresh();

  /* ---------- Arrastrar con el ratón cuando el carril no está fijado ---------- */
  if (finePointer) {
    let down = false;
    let moved = false;
    let startX = 0;
    let startLeft = 0;
    track.addEventListener('pointerdown', (e) => {
      if (pinned || e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true;
      moved = false;
      startX = e.clientX;
      startLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const d = e.clientX - startX;
      if (!moved && Math.abs(d) > 6) {
        moved = true;
        track.classList.add('is-dragging');
      }
      if (moved) track.scrollLeft = startLeft - d;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      track.classList.remove('is-dragging');
      setTimeout(() => (moved = false), 0);
    });
    track.addEventListener(
      'click',
      (e) => {
        if (moved) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
    );
  }

  /* ---------- Visor ---------- */
  initViewer(track, () => visible);
}

function initViewer(track, getVisible) {
  const viewer = qs('#viewer');
  if (!viewer) return;
  const stage = qs('.viewer__stage', viewer);
  const fig = qs('.viewer__figure', viewer);
  const img = qs('.viewer__img', viewer);
  const title = qs('.viewer__title', viewer);
  const ig = qs('.viewer__ig', viewer);
  const count = qs('.viewer__count', viewer);
  const btnClose = qs('.viewer__close', viewer);
  const outside = qsa('#nav, main, body > footer, .fab');
  let list = [];
  let index = 0;
  let lastFocus = null;
  let zoom = false;
  let hideTimer = 0;

  const full = (t) => `img/${t.archivo}-1600.webp`;
  function show(i) {
    index = (i + list.length) % list.length;
    const t = list[index].t;
    setZoom(false);
    img.src = full(t);
    img.alt = t.alt;
    title.textContent = caption(t);
    if (t.enlace) {
      ig.hidden = false;
      ig.href = t.enlace;
    } else ig.hidden = true;
    count.textContent = `${index + 1} / ${list.length}`;
    [1, -1].forEach((d) => {
      const n = list[(index + d + list.length) % list.length];
      if (n) new Image().src = full(n.t);
    });
  }
  function swap(dir) {
    if (list.length < 2) return;
    if (reduced || !fig.animate) return show(index + dir);
    const out = fig.animate(
      [
        { opacity: 1, transform: 'translate3d(0,0,0)' },
        { opacity: 0, transform: `translate3d(${-dir * 40}px,0,0)` },
      ],
      { duration: 150, easing: 'ease-in' }
    );
    out.onfinish = () => {
      show(index + dir);
      fig.animate(
        [
          { opacity: 0, transform: `translate3d(${dir * 40}px,0,0)` },
          { opacity: 1, transform: 'translate3d(0,0,0)' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    };
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowRight') swap(1);
    else if (e.key === 'ArrowLeft') swap(-1);
    else if (e.key === 'Tab') trapFocus(e, viewer);
  }
  function open(i, opener) {
    list = getVisible();
    if (!list.length) return;
    clearTimeout(hideTimer);
    lastFocus = opener || document.activeElement;
    show(i);
    viewer.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => viewer.classList.add('is-open')));
    outside.forEach((el) => el.setAttribute('inert', ''));
    lockScroll();
    document.addEventListener('keydown', onKey);
    btnClose.focus({ preventScroll: true });
  }
  function close() {
    viewer.classList.remove('is-open');
    outside.forEach((el) => el.removeAttribute('inert'));
    unlockScroll();
    document.removeEventListener('keydown', onKey);
    hideTimer = setTimeout(() => {
      viewer.hidden = true;
      setZoom(false);
    }, reduced ? 0 : 320);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  function setZoom(on, x, y) {
    zoom = on;
    viewer.classList.toggle('is-zoomed', on);
    if (on) {
      const r = img.getBoundingClientRect();
      img.style.transformOrigin = `${(((x - r.left) / r.width) * 100).toFixed(1)}% ${(((y - r.top) / r.height) * 100).toFixed(1)}%`;
      img.style.transform = 'scale(2.2)';
    } else {
      img.style.transform = '';
    }
  }

  track.addEventListener('click', (e) => {
    const btn = e.target.closest('.work__btn');
    if (!btn) return;
    const li = btn.closest('.work');
    const i = getVisible().findIndex((it) => it.li === li);
    if (i >= 0) open(i, btn);
  });
  btnClose.addEventListener('click', close);
  qs('.viewer__prev', viewer).addEventListener('click', () => swap(-1));
  qs('.viewer__next', viewer).addEventListener('click', () => swap(1));

  // Gestos
  let pid = null;
  let sx = 0, sy = 0, dx = 0, dy = 0;
  let downTarget = null;
  let lastTap = 0;
  let tapTimer = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    pid = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    dx = dy = 0;
    downTarget = e.target;
    fig.style.transition = 'none';
    try {
      stage.setPointerCapture(pid);
    } catch (err) {}
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    if (zoom) {
      const r = img.getBoundingClientRect();
      img.style.transformOrigin = `${(clamp((e.clientX - r.left) / r.width) * 100).toFixed(1)}% ${(clamp((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`;
      return;
    }
    dx = e.clientX - sx;
    dy = e.clientY - sy;
    if (Math.abs(dx) > Math.abs(dy)) fig.style.transform = `translate3d(${dx}px,0,0)`;
    else if (dy > 0) fig.style.transform = `translate3d(0,${dy}px,0) scale(${(1 - Math.min(dy / 1400, 0.12)).toFixed(3)})`;
  });
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    fig.style.transition = '';
    fig.style.transform = '';
    const moved = Math.abs(dx) > 8 || Math.abs(dy) > 8;
    if (!zoom && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) return swap(dx < 0 ? 1 : -1);
    if (!zoom && dy > 110 && dy > Math.abs(dx)) return close();
    if (moved || e.type === 'pointercancel') return;
    // Toque: doble toque sobre la foto amplía; un toque fuera de la foto cierra
    const now = performance.now();
    if (downTarget === img) {
      if (now - lastTap < 320) {
        clearTimeout(tapTimer);
        setZoom(!zoom, e.clientX, e.clientY);
        lastTap = 0;
      } else lastTap = now;
    } else if (downTarget === stage || downTarget === fig) {
      clearTimeout(tapTimer);
      tapTimer = setTimeout(close, 60);
    }
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  img.addEventListener('dblclick', (e) => {
    if (e.pointerType === 'touch') return;
    setZoom(!zoom, e.clientX, e.clientY);
  });
}
