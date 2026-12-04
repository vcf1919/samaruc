/* Hero «Así nace un tatuaje»
   Un trabajo real de Abel nace con el scroll: 01 Plantilla · 02 Línea · 03 Sombra · 04 Color.

   - WebGL (por defecto): las líneas (diferencia de dos desenfoques gaussianos de la luminancia, que saca los
     trazos oscuros como un calco) y el ruido se calculan UNA vez en una textura. En cada fotograma solo se
     mezclan capas. Se dibuja solo mientras el hero está en pantalla y cambia algo.
   - Alternativa (sin WebGL, movimiento reducido o dispositivo lento): cuatro fotogramas generados una vez
     con canvas 2D que se funden por pasos.
   - Para probar un modo concreto: ?hero=webgl o ?hero=fallback */
import { reduced, lowEnd, modest, params, desktopMQ, clamp, qs, qsa, onIdle } from './env.js';
import { onScroll, onRefresh, scrollToY } from './scroll.js';

/* Contorno del tatuaje en la foto del hero: puntos [x, y] de 0 a 1 desde la esquina superior izquierda.
   La plantilla y la tinta solo se dibujan dentro (con el borde difuminado), así no salen la pierna ni el
   fondo. Si cambias la foto del hero, redibuja este contorno. */
const TATTOO = [
  [0.135, 0.19], [0.16, 0.15], [0.23, 0.12], [0.3, 0.108], [0.68, 0.108], [0.715, 0.14], [0.728, 0.31],
  [0.74, 0.5], [0.765, 0.64], [0.79, 0.74], [0.745, 0.81], [0.64, 0.875], [0.52, 0.935], [0.39, 0.92],
  [0.305, 0.835], [0.24, 0.69], [0.215, 0.52], [0.19, 0.38], [0.15, 0.27],
];
const POS_Y = 0.42; // object-position vertical del hero (igual que en el CSS)
const STEP_P = [0.2, 0.49, 0.74, 1]; // estado que se muestra al pulsar cada paso (modo sin scroll)

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
`;

/* Pasada 1: luminancia con desenfoque gaussiano 3×3 (σ ≈ 1 px a 600 px de ancho) */
const FRAG_BLUR = HEAD + `
uniform sampler2D uImg;
uniform vec2 uTexel;
uniform float uScale;
float L(vec2 p) { return dot(texture2D(uImg, p).rgb, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 o = uTexel * 1.25 * uScale;
  float s = L(vUv) * 4.0;
  s += (L(vUv + vec2(o.x, 0.0)) + L(vUv - vec2(o.x, 0.0)) + L(vUv + vec2(0.0, o.y)) + L(vUv - vec2(0.0, o.y))) * 2.0;
  s += L(vUv + o) + L(vUv - o) + L(vUv + vec2(o.x, -o.y)) + L(vUv + vec2(-o.x, o.y));
  gl_FragColor = vec4(vec3(s / 16.0), 1.0);
}`;

/* Pasada 2: R = trazo (desenfoque ancho menos desenfoque fino: positivo sobre las líneas oscuras), G = luminancia
   suavizada, B y A = ruido fractal (frente de la aguja y zonas de color) */
const FRAG_DATA = HEAD + `
uniform sampler2D uBlur;
uniform vec2 uTexel;
uniform vec2 uAspect;
uniform float uScale;
float L(vec2 p) { return texture2D(uBlur, p).r; }
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + 11.7;
    a *= 0.5;
  }
  return v;
}
void main() {
  float c0 = L(vUv);
  float big = 0.0;
  float ws = 0.0;
  for (int j = -3; j <= 3; j++) {
    for (int i = -3; i <= 3; i++) {
      vec2 o = vec2(float(i), float(j)) * 1.5;
      float w = exp(-dot(o, o) / 11.52);
      big += L(vUv + o * uTexel * uScale) * w;
      ws += w;
    }
  }
  float dog = big / ws - c0;
  vec2 q = vUv * uAspect;
  gl_FragColor = vec4(clamp(dog * 4.0, 0.0, 1.0), c0, fbm(q * 6.0), fbm(q * 2.2 + 17.3));
}`;

/* Composición de cada fotograma */
const FRAG_MAIN = HEAD + `
uniform sampler2D uImg;
uniform sampler2D uData;
uniform sampler2D uMask;
uniform vec2 uRes;
uniform vec4 uCover;
uniform float uP;
uniform float uIntro;
uniform float uDpr;
uniform vec3 uNeedle;
uniform float uShine;

const vec3 PAPER = vec3(0.973, 0.965, 0.949);
const vec3 VIOLET = vec3(0.357, 0.310, 0.639);
const vec3 INK = vec3(0.059, 0.055, 0.051);

float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

void main() {
  vec2 iuv = vUv * uCover.xy + uCover.zw;
  vec3 col = texture2D(uImg, iuv).rgb;
  vec4 d = texture2D(uData, iuv);
  float dog = d.r * 0.25;
  float blum = d.g;
  float n1 = d.b;
  float n2 = d.a;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));

  float tmask = smoothstep(0.15, 0.85, texture2D(uMask, iuv).r);

  float aspect = uRes.x / uRes.y;
  vec2 sp = vec2(vUv.x, 1.0 - vUv.y);
  float k = aspect * 0.6;
  float g = (sp.x * k + sp.y) / (k + 1.0);

  float pS = clamp(uP / 0.25, 0.0, 1.0);
  float pL = clamp((uP - 0.25) / 0.25, 0.0, 1.0);
  float pG = clamp((uP - 0.5) / 0.25, 0.0, 1.0);
  float pC = clamp((uP - 0.75) / 0.25, 0.0, 1.0);

  /* 01 Plantilla: piel limpia (la foto, muy pálida) y líneas violetas finas, con un leve corrido */
  float ghost = mix(0.07, 0.15, pS);
  vec3 c = PAPER * (1.0 - ghost * (1.0 - blum));
  float appear = smoothstep(n1 - 0.12, n1 + 0.04, uIntro * 1.3 - 0.15);
  float st = smoothstep(0.026, 0.1, dog) * (0.8 + 0.2 * n1);
  float bleed = smoothstep(0.014, 0.05, dog) * 0.16;
  float stencil = max(st, bleed) * tmask * appear * mix(0.86, 1.0, pS);

  /* 02 Línea: el frente de la aguja (máscara de ruido fractal en diagonal) convierte el violeta en tinta negra */
  float frontL = pL * 1.32 - 0.16;
  float gl = g + (n1 - 0.5) * 0.3;
  float inked = 1.0 - smoothstep(frontL - 0.012, frontL + 0.012, gl);
  float lineM = smoothstep(0.018, 0.065, dog) * tmask;
  c = mix(c, VIOLET, stencil * (1.0 - inked * 0.94));
  c = mix(c, INK, lineM * inked);

  /* 03 Sombra: los grises (foto en escala de grises, en multiplicar) entran con un tramado tipo Bayer */
  float h = (1.0 - sp.y) * 0.75 + (1.0 - sp.x) * 0.25 + (n2 - 0.5) * 0.45;
  float frontG = pG * 1.7 - 0.25;
  float fill = clamp((frontG - h) / 0.13, 0.0, 1.0);
  float bay = bayer8(gl_FragCoord.xy / (uDpr * 2.0));
  float shadeM = step(bay + 0.002, fill);
  vec3 grayT = vec3(lum) * vec3(1.02, 1.0, 0.97) + 0.02;
  c *= mix(vec3(1.0), grayT, shadeM);

  /* 04 Color: entra por zonas con otro frente orgánico; al 100 % queda la foto original intacta */
  float zc = n2 * 0.7 + g * 0.3 + (n1 - 0.5) * 0.06;
  float frontC = pC * 0.95 + 0.06;
  float colM = 1.0 - smoothstep(frontC - 0.025, frontC + 0.025, zc);
  c = mix(c, col, colM);
  if (uP > 0.9985) c = col;

  /* Punto de luz de la aguja, con un temblor mínimo (posición calculada en la CPU) */
  vec2 dn = (sp - uNeedle.xy) * vec2(aspect, 1.0);
  float r2 = dot(dn, dn);
  c += vec3(1.0, 0.9, 0.8) * (exp(-r2 / 0.00009) * 0.85 + exp(-r2 / 0.0009) * 0.12) * uNeedle.z;

  /* Brillo de tinta recién hecha: una banda especular cruza una vez al terminar */
  if (uShine >= 0.0) {
    float b = mix(-0.25, 1.25, uShine);
    float band = exp(-pow((g + (n1 - 0.5) * 0.08 - b) / 0.07, 2.0));
    c += vec3(band * (0.1 + 0.28 * (1.0 - lum)) * (0.35 + 0.65 * tmask));
  }

  gl_FragColor = vec4(c, 1.0);
}`;

const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function initHero() {
  const hero = qs('.hero');
  if (!hero) return;
  const sticky = qs('.hero__sticky', hero);
  const text = qs('.hero__text', hero);
  const specimen = qs('.hero__specimen', hero);
  const stage = qs('.hero__stage', hero);
  const img = qs('.hero__img', stage);
  const items = qsa('.hero__steps-list li', hero);
  const bar = qs('.hero__progress span', hero);
  if (!stage || !img) return;

  const forced = params.get('hero');
  const interactive = reduced; // movimiento reducido: sin fijar, los pasos se eligen con botones
  let mode = forced === 'webgl' ? 'webgl' : forced === 'fallback' || reduced || lowEnd ? 'frames' : 'webgl';

  const state = { target: interactive ? 1 : 0, current: interactive ? 1 : 0, start: 0, end: 1, visible: true };
  let activeStep = 3;
  let renderer = null;
  let raf = 0;
  let last = 0;
  let lastStep = -1;

  /* ---------- Progreso a partir del scroll ---------- */
  function measure() {
    const top = hero.getBoundingClientRect().top + window.scrollY;
    if (desktopMQ.matches) {
      state.start = top;
      state.end = top + hero.offsetHeight - sticky.offsetHeight;
    } else {
      const pad = parseFloat(getComputedStyle(sticky).paddingTop) || 0;
      state.start = top + pad + text.offsetHeight;
      state.end = top + hero.offsetHeight - specimen.offsetHeight;
    }
  }
  const range = () => Math.max(1, (state.end - state.start) * 0.9);
  measure();
  onRefresh(() => {
    measure();
    if (renderer && renderer.resize) renderer.resize();
    request();
  });
  if (!interactive) {
    onScroll((y) => {
      const p = clamp((y - state.start) / range());
      if (p !== state.target) {
        state.target = p;
        request();
      }
    });
  }

  /* ---------- Pasos ---------- */
  if (interactive) hero.classList.add('hero--interactive');
  items.forEach((li, i) => {
    const b = li.querySelector('button');
    if (!b) return;
    if (interactive) b.tabIndex = 0;
    b.addEventListener('click', () => {
      if (interactive) {
        activeStep = i;
        state.target = STEP_P[i];
        if (renderer && renderer.instant) state.current = state.target;
        request();
      } else {
        scrollToY(state.start + range() * (i * 0.25 + 0.2));
      }
    });
  });

  function updateUI(p) {
    const k = interactive ? activeStep : Math.min(3, Math.floor(p * 4 + 1e-4));
    if (k !== lastStep) {
      lastStep = k;
      items.forEach((li, i) => {
        li.classList.toggle('is-active', i === k);
        li.classList.toggle('is-done', i < k);
        const b = li.querySelector('button');
        if (i === k) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      });
      if (renderer && renderer.step) renderer.step(k);
    }
    if (bar) bar.style.transform = `scaleX(${interactive ? (k + 1) / 4 : p.toFixed(4)})`;
  }

  /* ---------- Bucle de dibujo (solo mientras hay cambios y el hero se ve) ---------- */
  const SMOOTH = desktopMQ.matches ? 0.22 : 0.16;
  function request() {
    if (!raf && state.visible) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(100, now - last) : 16.7;
    last = now;
    const diff = state.target - state.current;
    if (Math.abs(diff) < 0.0005) state.current = state.target;
    else state.current += diff * (1 - Math.pow(1 - SMOOTH, dt / 16.67));
    updateUI(state.current);
    let busy = state.current !== state.target;
    if (renderer && renderer.draw) busy = renderer.draw(state.current, now, dt) || busy;
    if (busy) request();
    else last = 0;
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      ([en]) => {
        state.visible = en.isIntersecting;
        if (state.visible) request();
      },
      { rootMargin: '120px 0px' }
    ).observe(hero);
  }

  /* ---------- Arranque ---------- */
  function whenIntroDone(fn) {
    if (document.documentElement.classList.contains('intro')) document.addEventListener('intro:done', fn, { once: true });
    else fn();
  }

  function startFrames() {
    mode = 'frames';
    if (interactive) stage.classList.add('is-live'); // el paso 04 es la foto original
    const build = () => {
      const k = interactive ? activeStep : Math.min(3, Math.floor(state.current * 4 + 1e-4));
      try {
        renderer = createFramesRenderer(stage, img, k);
      } catch (err) {
        renderer = null;
        hero.classList.add('hero--static');
        return;
      }
      stage.classList.add('is-live');
      lastStep = -1;
      updateUI(state.current);
    };
    if (interactive) onIdle(build);
    else build();
  }

  function startWebGL() {
    const dpr = modest ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    let r = null;
    try {
      r = createWebGLRenderer(stage, img, {
        dpr,
        strict: forced !== 'webgl',
        onFail() {
          if (renderer === r) {
            r.destroy();
            renderer = null;
            startFrames();
          }
        },
      });
    } catch (err) {
      console.warn('Hero WebGL no disponible', err);
      r = null;
    }
    if (!r) return startFrames();
    renderer = r;
    r.draw(state.current, performance.now(), 16.7);
    // La <img> deja de verse pálida cuando el canvas ya la tapa del todo
    setTimeout(() => stage.classList.add('is-live'), 650);
    whenIntroDone(() => {
      r.startIntro();
      request();
    });
    request();
  }

  updateUI(state.current);
  imageReady(img)
    .then(() => (mode === 'webgl' ? startWebGL() : startFrames()))
    .catch(() => hero.classList.add('hero--static'));
}

/* Máscara del tatuaje: el contorno TATTOO relleno en un lienzo pequeño (proporción de la foto) y difuminado
   con dos pasadas de caja. Blanco dentro, negro fuera. */
function tattooMask(nw, nh) {
  const w = 120;
  const h = Math.max(1, Math.round((w * nh) / nw));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000';
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff';
  x.beginPath();
  TATTOO.forEach(([px, py], i) => (i ? x.lineTo(px * w, py * h) : x.moveTo(px * w, py * h)));
  x.closePath();
  x.fill();
  const im = x.getImageData(0, 0, w, h);
  const d = im.data;
  let v = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) v[i] = d[i * 4];
  for (let k = 0; k < 2; k++) v = boxBlur(v, w, h, 3);
  for (let i = 0; i < w * h; i++) {
    const j = i * 4;
    d[j] = d[j + 1] = d[j + 2] = v[i];
    d[j + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return c;
}

/* Desenfoque de caja separable (radio r) sobre un array de w × h */
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[o + Math.min(w - 1, Math.max(0, x + k))];
      tmp[o + x] = s / n;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x];
      out[y * w + x] = s / n;
    }
  }
  return out;
}

/* Desenfoque gaussiano separable (sigma en píxeles) sobre un array de w × h */
function gaussBlur(src, w, h, sigma) {
  const r = Math.max(1, Math.ceil(sigma * 3));
  const k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const xx = x + i;
        s += src[o + (xx < 0 ? 0 : xx >= w ? w - 1 : xx)] * k[i + r];
      }
      tmp[o + x] = s;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) {
        const yy = y + i;
        s += tmp[(yy < 0 ? 0 : yy >= h ? h - 1 : yy) * w + x] * k[i + r];
      }
      out[y * w + x] = s;
    }
  }
  return out;
}

/* Espera a que la foto del hero esté lista. Si falla (red, caché o un tamaño del srcset que no llega),
   la vuelve a pedir sin srcset: primero la de 800 px y después la de 1200 px, con la caché saltada. */
function imageReady(img) {
  const base = (img.getAttribute('src') || '').replace(/-\d+\.webp.*$/, '');
  const retries = base ? [`${base}-800.webp?r=1`, `${base}-1200.webp?r=2`] : [];
  return new Promise((resolve, reject) => {
    const ok = () => img.complete && img.naturalWidth > 0;
    const retry = () => {
      const next = retries.shift();
      if (!next) return reject(new Error('hero image'));
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      img.src = next;
    };
    img.addEventListener('load', () => ok() && resolve());
    img.addEventListener('error', retry);
    if (ok()) resolve();
    else if (img.complete) retry(); // ya había fallado antes de que llegara este script
  }).then(() => (img.decode ? img.decode().catch(() => {}) : null));
}

/* ============================================================================================
   WebGL
   ============================================================================================ */
function createWebGLRenderer(stage, img, { dpr, strict, onFail }) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: strict,
  });
  if (!gl) return null;
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  if (!hp || hp.precision < 16) return null;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  const vs = compile(gl.VERTEX_SHADER, VERT);
  function program(fragSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }
  const pBlur = program(FRAG_BLUR);
  const pData = program(FRAG_DATA);
  const pMain = program(FRAG_MAIN);

  // Triángulo que cubre toda la pantalla
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function texture(w, h, source) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return t;
  }

  // Foto (≤ 1600 px). La y de la textura va hacia arriba, como en GL.
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const imgTex = texture(0, 0, img);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  // Precálculo, una sola vez, en el espacio de la imagen
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  const dw = Math.min(nw, window.innerWidth < 768 ? 600 : 760);
  const dh = Math.round((dw * nh) / nw);
  const scale = dw / 600; // los desenfoques se miden a 600 px de ancho para que el trazo sea igual en cualquier tamaño
  function target(tex) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo');
    return fb;
  }
  const blurTex = texture(dw, dh);
  const dataTex = texture(dw, dh);
  const fbBlur = target(blurTex);
  const fbData = target(dataTex);
  gl.viewport(0, 0, dw, dh);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbBlur);
  gl.useProgram(pBlur.p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, imgTex);
  gl.uniform1i(pBlur.u.uImg, 0);
  gl.uniform2f(pBlur.u.uTexel, 1 / dw, 1 / dh);
  gl.uniform1f(pBlur.u.uScale, scale);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbData);
  gl.useProgram(pData.p);
  gl.bindTexture(gl.TEXTURE_2D, blurTex);
  gl.uniform1i(pData.u.uBlur, 0);
  gl.uniform2f(pData.u.uTexel, 1 / dw, 1 / dh);
  gl.uniform2f(pData.u.uAspect, dw / dh, 1);
  gl.uniform1f(pData.u.uScale, scale);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbBlur);
  gl.deleteFramebuffer(fbData);
  gl.deleteTexture(blurTex);

  // Contorno del tatuaje (pequeño y difuminado; el filtrado lineal lo suaviza al ampliarlo)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const maskTex = texture(0, 0, tattooMask(nw, nh));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  // Composición
  gl.useProgram(pMain.p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, imgTex);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, dataTex);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, maskTex);
  const U = pMain.u;
  gl.uniform1i(U.uImg, 0);
  gl.uniform1i(U.uData, 1);
  gl.uniform1i(U.uMask, 2);

  stage.appendChild(canvas);

  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    onFail();
  });

  let cur = dpr;
  let cssW = 1;
  let cssH = 1;
  let cover = [1, 1, 0, 0];
  function resize() {
    const r = stage.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    const w = Math.max(1, Math.round(cssW * cur));
    const h = Math.max(1, Math.round(cssH * cur));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ia = nw / nh;
    const sa = cssW / cssH;
    let sx = 1, sy = 1, ox = 0, oy = 0;
    if (sa > ia) {
      sy = ia / sa;
      oy = (1 - sy) * (1 - POS_Y);
    } else {
      sx = sa / ia;
      ox = (1 - sx) * 0.5;
    }
    cover = [sx, sy, ox, oy];
    gl.useProgram(pMain.p);
    gl.uniform4f(U.uCover, sx, sy, ox, oy);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, cur);
  }
  resize();

  let introStart = 0;
  let shineStart = 0;
  let shineArmed = true;
  let needleA = 0;
  let lastP = -1;
  let lastMove = 0;
  let finalShown = false;
  let shown = false;
  // Control de rendimiento: si va lento, primero baja a 1x y, si sigue, pasa a la alternativa
  let perfFrames = 0;
  let perfAcc = 0;
  let warm = 0;

  function draw(p, now, dt) {
    if (lost) return false;
    const intro = introStart ? clamp((now - introStart) / 1400) : 0;
    if (p !== lastP) {
      lastMove = now;
      lastP = p;
    }
    const pL = clamp((p - 0.25) / 0.25);
    const working = pL > 0 && pL < 1 && now - lastMove < 520;
    needleA += ((working ? 1 : 0) - needleA) * (1 - Math.pow(0.86, dt / 16.67));
    if (needleA < 0.003) needleA = 0;

    if (p >= 0.999 && shineArmed) {
      shineArmed = false;
      shineStart = now;
    }
    if (p < 0.8) shineArmed = true;
    let shine = -1;
    if (shineStart) {
      const t = (now - shineStart) / 1500;
      if (t < 1) shine = t;
      else shineStart = 0;
    }

    // Aguja: recorre el frente de un lado a otro (solo sobre el ancho del tatuaje), con un temblor mínimo
    let nx = 0, ny = 0, nz = 0;
    if (needleA > 0) {
      const k = (cssW / cssH) * 0.6;
      const F = (pL * 1.32 - 0.16) * (k + 1);
      const x0 = Math.max(0, (F - 1) / k, (0.22 - cover[2]) / cover[0]);
      const x1 = Math.min(1, F / k, (0.74 - cover[2]) / cover[0]);
      if (x1 > x0) {
        const s = 0.5 + 0.4 * Math.sin(now * 0.0021) + 0.08 * Math.sin(now * 0.0057);
        nx = x0 + (x1 - x0) * s + Math.sin(now * 0.061) * 0.0016;
        ny = F - nx * k + Math.cos(now * 0.047) * 0.0016;
        nz = needleA * smooth(0, 0.04, pL) * (1 - smooth(0.96, 1, pL));
      }
    }

    // Al terminar el brillo se deja ver la foto nítida (la <img>) bajo el canvas
    const isFinal = p >= 0.999 && !shineStart;
    gl.useProgram(pMain.p);
    if (!isFinal) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(U.uP, p);
      gl.uniform1f(U.uIntro, intro);
      gl.uniform3f(U.uNeedle, nx, ny, nz);
      gl.uniform1f(U.uShine, shine);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (!shown || isFinal !== finalShown) {
      shown = true;
      finalShown = isFinal;
      canvas.classList.toggle('is-on', !isFinal);
    }

    const busy = (introStart > 0 && intro < 1) || needleA > 0 || shine >= 0;
    if (warm < 20) warm++;
    else {
      perfFrames++;
      perfAcc += dt;
      if (perfFrames >= 50) {
        const avg = perfAcc / perfFrames;
        perfFrames = 0;
        perfAcc = 0;
        if (avg > 34) {
          if (cur > 1) {
            cur = 1;
            resize();
            warm = 0;
          } else {
            onFail();
          }
        }
      }
    }
    return busy;
  }

  return {
    instant: false,
    draw,
    resize,
    startIntro() {
      if (!introStart) introStart = performance.now();
    },
    destroy() {
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext && !lost) ext.loseContext();
      canvas.remove();
    },
  };
}

/* ============================================================================================
   Alternativa: cuatro fotogramas generados una vez con canvas 2D
   01 plantilla y 02 línea se calculan aquí; 03 es la foto en grises; 04 es la foto original (la <img>).
   ============================================================================================ */
function createFramesRenderer(stage, img, initialStep) {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  const W = Math.min(nw, window.innerWidth < 768 ? 600 : 760);
  const H = Math.round((W * nh) / nw);
  const work = document.createElement('canvas');
  work.width = W;
  work.height = H;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);
  const src = ctx.getImageData(0, 0, W, H).data;
  const N = W * H;

  const lum = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) lum[i] = (0.299 * src[j] + 0.587 * src[j + 1] + 0.114 * src[j + 2]) / 255;

  // Trazo: desenfoque ancho menos desenfoque fino (como en WebGL)
  const s = W / 600;
  const g1 = gaussBlur(lum, W, H, 1.0 * s);
  const g2 = gaussBlur(lum, W, H, 2.6 * s);

  // Contorno del tatuaje a tamaño completo (el lienzo amplía la máscara pequeña con suavizado)
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tattooMask(nw, nh), 0, 0, W, H);
  const md = ctx.getImageData(0, 0, W, H).data;

  const a = ctx.createImageData(W, H);
  const b = ctx.createImageData(W, H);
  const A = a.data;
  const B = b.data;
  const PAPER = [248, 246, 242];
  const VIO = [91, 79, 163];
  const INK = [15, 14, 13];
  for (let i = 0; i < N; i++) {
    const j = i * 4;
    const tm = smooth(0.15, 0.85, md[j] / 255);
    const dog = g2[i] - g1[i];
    const st = Math.max(smooth(0.026, 0.1, dog) * 0.9, smooth(0.014, 0.05, dog) * 0.16) * tm;
    const lm = smooth(0.018, 0.065, dog) * tm;
    const baseA = 1 - 0.12 * (1 - g1[i]);
    const baseB = 1 - 0.14 * (1 - g1[i]);
    for (let c = 0; c < 3; c++) {
      const pa = PAPER[c] * baseA;
      A[j + c] = pa + (VIO[c] - pa) * st;
      const pb = PAPER[c] * baseB;
      B[j + c] = pb + (INK[c] - pb) * lm;
    }
    A[j + 3] = 255;
    B[j + 3] = 255;
  }

  const mk = (data) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    c.className = 'hero__frame';
    c.setAttribute('aria-hidden', 'true');
    c.getContext('2d').putImageData(data, 0, 0);
    return c;
  };
  const fStencil = mk(a);
  const fLine = mk(b);
  const fGray = img.cloneNode(false);
  fGray.className = 'hero__frame';
  fGray.alt = '';
  fGray.setAttribute('aria-hidden', 'true');
  fGray.removeAttribute('fetchpriority');
  fGray.style.filter = 'grayscale(1) contrast(1.06)';
  // De abajo arriba: gris, línea, plantilla (la foto a color, debajo de todo).
  // Entran ya en su estado para que no se vea la foto a color durante el fundido inicial.
  const frames = [fStencil, fLine, fGray];
  frames.forEach((f, i) => f.classList.toggle('is-on', i >= initialStep));
  stage.append(fGray, fLine, fStencil);

  return {
    instant: true,
    step(k) {
      frames.forEach((f, i) => f.classList.toggle('is-on', i >= k));
    },
    draw() {
      return false;
    },
    destroy() {
      frames.forEach((f) => f.remove());
    },
  };
}
