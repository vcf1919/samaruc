/* Horario: «Abierto ahora» o «Cerrado», calculado con la hora de Madrid, y el día de hoy resaltado.
   Horario de Google (diciembre de 2026). En minutos desde las 00:00. */
import { qs, qsa } from './env.js';

const SCHEDULE = {
  0: [],
  1: [[17 * 60, 20 * 60]],
  2: [[11 * 60, 13 * 60 + 30], [17 * 60, 20 * 60]],
  3: [[11 * 60, 13 * 60 + 30], [17 * 60, 20 * 60]],
  4: [[11 * 60, 13 * 60 + 30], [17 * 60, 20 * 60]],
  5: [[11 * 60, 13 * 60 + 30], [17 * 60, 20 * 60]],
  6: [[11 * 60, 18 * 60]],
};
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fmt = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

function madridNow() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => (parts.find((p) => p.type === type) || {}).value;
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const min = (parseInt(get('hour'), 10) % 24) * 60 + parseInt(get('minute'), 10);
  return { day, min };
}

export function initHours() {
  const status = qs('#open-status');
  const table = qs('#hours');
  if (!status || !table) return;
  const text = qs('.visit__status-text', status);

  function update() {
    let now;
    try {
      now = madridNow();
    } catch (e) {
      return;
    }
    if (now.day < 0) return;
    qsa('tr[data-day]', table).forEach((tr) => tr.classList.toggle('is-today', Number(tr.dataset.day) === now.day));
    const today = SCHEDULE[now.day];
    const open = today.find(([a, b]) => now.min >= a && now.min < b);
    if (open) {
      text.textContent = `Abierto ahora · cierra a las ${fmt(open[1])}`;
      status.classList.add('is-open');
      status.classList.remove('is-closed');
      return;
    }
    let msg = 'Cerrado ahora';
    const later = today.find(([a]) => a > now.min);
    if (later) msg += ` · abre hoy a las ${fmt(later[0])}`;
    else {
      for (let i = 1; i <= 7; i++) {
        const d = (now.day + i) % 7;
        if (SCHEDULE[d].length) {
          msg += ` · abre ${i === 1 ? 'mañana' : `el ${DAYS[d]}`} a las ${fmt(SCHEDULE[d][0][0])}`;
          break;
        }
      }
    }
    text.textContent = msg;
    status.classList.add('is-closed');
    status.classList.remove('is-open');
  }
  update();
  setInterval(update, 60 * 1000);
}
