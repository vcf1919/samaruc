/* Mapa 3D: MapLibre GL + teselas vectoriales de OpenFreeMap (sin clave).
   Se carga solo cuando la sección se acerca a la pantalla. Edificios extruidos en hueso y mortero,
   inclinación de 60°, giro lento mientras se ve y marcador bermellón en Carrer Asturias, 4.
   Sin WebGL o si falla la carga, se queda la tarjeta con la dirección. */
import { reduced, desktopMQ } from './env.js';

const VERSION = '5.24.1';
const CDN = `https://cdn.jsdelivr.net/npm/maplibre-gl@${VERSION}/dist/`;
const CENTER = [-0.4043599, 39.4076172];

const C = {
  bg: '#E9E4DC',
  land: '#E3DCD1',
  green: '#DCDACB',
  water: '#D6D1C9',
  road: '#F8F6F2',
  casing: '#D8CEC1',
  rail: '#CDC4B8',
  b0: '#EEE9E1',
  b1: '#E2D3C3',
  label: '#5E574F',
  halo: '#F6F2EC',
};

const ROADS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'street'];

const STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  light: { anchor: 'viewport', color: '#ffffff', intensity: 0.32, position: [1.3, 200, 35] },
  sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': C.bg } },
    { id: 'cubierta', type: 'fill', source: 'omt', 'source-layer': 'landcover', paint: { 'fill-color': C.green, 'fill-opacity': 0.55 } },
    { id: 'usos', type: 'fill', source: 'omt', 'source-layer': 'landuse', paint: { 'fill-color': C.land, 'fill-opacity': 0.6 } },
    { id: 'parques', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': C.green, 'fill-opacity': 0.75 } },
    { id: 'agua', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': C.water } },
    {
      id: 'calles-borde',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      filter: ['match', ['get', 'class'], ROADS, true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C.casing, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 1.6, 18, 30] },
    },
    {
      id: 'calles',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      filter: ['match', ['get', 'class'], ROADS, true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C.road, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.9, 18, 26] },
    },
    {
      id: 'tren',
      type: 'line',
      source: 'omt',
      'source-layer': 'transportation',
      filter: ['==', ['get', 'class'], 'rail'],
      paint: { 'line-color': C.rail, 'line-width': 1.4 },
    },
    {
      id: 'edificios',
      type: 'fill-extrusion',
      source: 'omt',
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, C.b0, 22, C.b1],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.96,
      },
    },
    {
      id: 'nombres-calles',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'transportation_name',
      minzoom: 15,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:es'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11.5,
        'text-letter-spacing': 0.03,
        'text-max-angle': 30,
      },
      paint: { 'text-color': C.label, 'text-halo-color': C.halo, 'text-halo-width': 1.4 },
    },
  ],
};

function loadCSS(href) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`link[href="${href}"]`)) return resolve();
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    l.onload = () => resolve();
    l.onerror = reject;
    document.head.appendChild(l);
  });
}

function loadJS(src) {
  return new Promise((resolve, reject) => {
    if (window.maplibregl) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) {
    return false;
  }
}

export async function initMap(el) {
  if (!webglOK()) return;
  await Promise.all([loadCSS(`${CDN}maplibre-gl.css`), loadJS(`${CDN}maplibre-gl.js`)]);
  const ml = window.maplibregl;
  if (!ml) return;

  const holder = document.createElement('div');
  holder.className = 'map__gl';
  holder.setAttribute('aria-hidden', 'true');
  el.appendChild(holder);

  const map = new ml.Map({
    container: holder,
    style: STYLE,
    center: CENTER,
    zoom: desktopMQ.matches ? 16.6 : 16.1,
    pitch: 60,
    bearing: -28,
    interactive: false,
    attributionControl: false,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
    fadeDuration: 0,
  });

  const marker = document.createElement('div');
  marker.className = 'marker';
  marker.innerHTML = '<span class="logo-emblema"></span>';
  new ml.Marker({ element: marker, anchor: 'center' }).setLngLat(CENTER).addTo(map);

  map.on('error', (e) => console.warn('Mapa:', e && e.error ? e.error.message : e));
  map.once('load', () => {
    el.classList.add('is-ready');
    if (!reduced) spin();
  });

  // Giro lento solo mientras el mapa se ve
  let visible = true;
  let raf = 0;
  let last = 0;
  function frame(now) {
    raf = 0;
    if (!visible) return;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    map.setBearing((map.getBearing() + dt * 0.0026) % 360);
    raf = requestAnimationFrame(frame);
  }
  function spin() {
    if (!raf && visible) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !reduced && el.classList.contains('is-ready')) spin();
    }).observe(el);
  }
  window.addEventListener('resize', () => map.resize());
}
