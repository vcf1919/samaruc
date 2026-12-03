/* Pide tu cita: el formulario compone el mensaje (no hay servidor).
   Salidas: WhatsApp (solo si la sección tiene data-whatsapp), «Copiar y abrir Instagram» y llamar. */
import { qs, qsa, toast } from './env.js';

const ARTICLE = { cuello: 'el', hombro: 'el', brazo: 'el', antebrazo: 'el', mano: 'la', pecho: 'el', abdomen: 'el', costado: 'el', espalda: 'la', cadera: 'la', muslo: 'el', pierna: 'la', pie: 'el' };
const SIZE = {
  pequeno: 'pequeño (menos de 10 cm)',
  mediano: 'de tamaño mediano',
  grande: 'grande',
  completa: 'de manga o pierna completa',
  espalda: 'de espalda completa',
};
const DISP = { mananas: 'por las mañanas', tardes: 'por las tardes', sabados: 'los sábados' };
const IG = {
  tatuaje: { url: 'https://ig.me/m/samaructattoo', handle: '@samaructattoo' },
  piercing: { url: 'https://ig.me/m/krol.piercer', handle: '@krol.piercer' },
};
const BACK_ONLY = ['espalda'];
const FRONT_ONLY = ['pecho', 'abdomen'];

const joinList = (arr) => (arr.length < 2 ? arr[0] || '' : `${arr.slice(0, -1).join(', ')} y ${arr[arr.length - 1]}`);
const capitalize = (s) => s.charAt(0).toLocaleUpperCase('es') + s.slice(1);

export function initBooking() {
  const sec = qs('#cita');
  if (!sec) return;
  const form = qs('#bform', sec);
  const tabs = qsa('[role="tab"]', sec);
  const panels = { tatuaje: qs('#panel-tatuaje', sec), piercing: qs('#panel-piercing', sec) };
  const out = qs('#bout-msg', sec);
  const wa = qs('#bout-wa', sec);
  const ig = qs('#bout-ig', sec);
  const handle = qs('#bout-handle', sec);
  const youNum = qs('[data-you-num]', sec);
  const phone = (sec.dataset.whatsapp || '').replace(/\D/g, '');
  let kind = 'tatuaje';

  /* ---------- Pestañas (ARIA tabs con flechas, Inicio y Fin) ---------- */
  function setKind(k, focus) {
    kind = k;
    tabs.forEach((t) => {
      const on = t.id === `tab-${k}`;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    Object.entries(panels).forEach(([key, el]) => {
      if (el) el.hidden = key !== k;
    });
    if (youNum) youNum.textContent = k === 'tatuaje' ? '06' : '03';
    ig.href = IG[k].url;
    if (handle) handle.textContent = IG[k].handle;
    update();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => setKind(t.id.replace('tab-', '')));
    t.addEventListener('keydown', (e) => {
      const n = tabs.length;
      let j = -1;
      if (e.key === 'ArrowRight') j = (i + 1) % n;
      else if (e.key === 'ArrowLeft') j = (i - 1 + n) % n;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = n - 1;
      if (j < 0) return;
      e.preventDefault();
      setKind(tabs[j].id.replace('tab-', ''), true);
    });
  });

  /* ---------- Silueta (la lista de zonas es la alternativa accesible) ---------- */
  const zones = qsa('.zone', sec);
  const zoneInputs = qsa('input[name="zona"]', sec);
  const hover = qs('.body-map__hover', sec);
  const views = qsa('.body-map__view', sec);
  const figs = { front: qs('.body-fig--front', sec), back: qs('.body-fig--back', sec) };
  const setView = (v) => {
    views.forEach((o) => o.classList.toggle('is-active', o.dataset.view === v));
    Object.entries(figs).forEach(([k, f]) => f && f.classList.toggle('is-active', k === v));
  };
  views.forEach((v) => v.addEventListener('click', () => setView(v.dataset.view)));
  function syncZones() {
    const on = new Set(zoneInputs.filter((i) => i.checked).map((i) => i.value));
    zones.forEach((z) => z.classList.toggle('is-on', on.has(z.dataset.zone)));
  }
  zones.forEach((z) => {
    z.addEventListener('click', () => {
      const input = zoneInputs.find((i) => i.value === z.dataset.zone);
      if (!input) return;
      input.checked = !input.checked;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    z.addEventListener('pointerenter', () => {
      if (hover) hover.textContent = z.dataset.label;
      zones.forEach((o) => o.classList.toggle('is-hover', o.dataset.zone === z.dataset.zone));
    });
    z.addEventListener('pointerleave', () => {
      zones.forEach((o) => o.classList.remove('is-hover'));
    });
  });

  /* ---------- Menores (piercing) ---------- */
  const minorBox = qs('input[name="menor"]', sec);
  const minorPolicy = qs('.minor-policy', sec);
  const minorChip = qs('input[data-minor]', sec);
  function minors(changed) {
    if (changed === minorChip && minorChip.checked && minorBox) minorBox.checked = true;
    if (minorPolicy) minorPolicy.hidden = !((minorBox && minorBox.checked) || (minorChip && minorChip.checked));
  }

  /* ---------- Mensaje ---------- */
  function compose() {
    const fd = new FormData(form);
    const name = String(fd.get('nombre') || '').trim().replace(/\s+/g, ' ');
    const parts = [name ? `Hola, soy ${capitalize(name)}.` : 'Hola.'];
    if (kind === 'tatuaje') {
      const zonas = fd.getAll('zona').map((z) => `${ARTICLE[z] || 'el'} ${z}`);
      const estilo = fd.get('estilo');
      const color = fd.get('color');
      const tam = fd.get('tamano');
      const cm = parseInt(fd.get('cm'), 10);
      const hasCm = cm > 0 && cm < 300;
      let s = 'Quiero un tatuaje';
      if (estilo && estilo !== '?') s += ` ${estilo}`;
      if (color === 'a color' || color === 'en negro y gris') s += ` ${color}`;
      if (zonas.length) s += ` en ${joinList(zonas)}`;
      const size = [];
      if (tam && SIZE[tam]) size.push(SIZE[tam]);
      if (hasCm) size.push(`de unos ${cm} cm`);
      if (size.length) s += `, ${size.join(', ')}`;
      const any = zonas.length || (estilo && estilo !== '?') || color === 'a color' || color === 'en negro y gris' || size.length;
      parts.push(any ? `${s}.` : 'Me gustaría pedir información para un tatuaje.');
      if (estilo === '?') parts.push('Aún no tengo claro el estilo.');
      if (color === 'abel') parts.push('El color, que lo decida Abel.');
      const idea = String(fd.get('idea') || '').trim().replace(/[.\s]+$/, '');
      if (idea) parts.push(`La idea: ${idea}.`);
      if (fd.get('referencia')) parts.push('Tengo foto de referencia.');
    } else {
      const ps = fd.getAll('piercing');
      const known = ps.filter((p) => p !== '?');
      if (known.length) parts.push(`Me gustaría pedir cita para ${joinList(known)}.`);
      else if (ps.includes('?')) parts.push('Quiero hacerme un piercing, pero aún no sé cuál.');
      else parts.push('Me gustaría pedir información para un piercing.');
      if (known.length && ps.includes('?')) parts.push('También tengo dudas sobre otro.');
      if (fd.get('menor')) parts.push('Es para un menor.');
    }
    const disp = fd.getAll('disp').map((d) => DISP[d]).filter(Boolean);
    if (disp.length) parts.push(`Me viene bien ${joinList(disp)}.`);
    return parts.join(' ');
  }

  function update() {
    const msg = compose();
    out.textContent = msg;
    if (phone && wa) {
      wa.hidden = false;
      wa.href = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    }
  }

  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', update);
  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'zona') {
      syncZones();
      if (t.checked && window.matchMedia('(max-width: 767px)').matches) {
        if (BACK_ONLY.includes(t.value)) setView('back');
        else if (FRONT_ONLY.includes(t.value)) setView('front');
      }
    }
    if (t.name === 'menor' || t.name === 'piercing') minors(t);
    update();
  });

  /* ---------- Copiar y abrir Instagram ---------- */
  ig.addEventListener('click', () => {
    const msg = out.textContent;
    const done = (ok) => toast(ok ? 'Mensaje copiado: pégalo en el chat' : 'No se ha podido copiar: mantén pulsado el mensaje para copiarlo');
    if (copySync(msg)) done(true);
    else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).then(() => done(true), () => done(false));
    else done(false);
    // El enlace sigue su curso y abre el chat de Instagram
  });

  syncZones();
  minors();
  setKind('tatuaje');
}

/* Copia síncrona: se hace dentro del mismo toque, antes de que se abra Instagram. */
function copySync(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.appendChild(ta);
  let ok = false;
  try {
    ta.select();
    ta.setSelectionRange(0, text.length);
    ok = document.execCommand('copy');
  } catch (e) {
    ok = false;
  }
  ta.remove();
  const sel = window.getSelection && window.getSelection();
  if (sel) sel.removeAllRanges();
  return ok;
}
