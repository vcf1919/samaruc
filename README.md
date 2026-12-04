# Samaruc Tattoo · web (demo)

Landing de una sola página para Samaruc Tattoo (tatuaje y piercing en Catarroja). Es un proyecto estático: HTML, CSS y JS, sin framework y sin paso de build. Todas las rutas son relativas.

```
index.html          la página (todo el contenido está aquí)
css/styles.css      estilos
js/                 main.js (arranque), hero.js (efecto «Así nace un tatuaje»), lookbook.js (galería y visor),
                    booking.js (pide tu cita), hours.js (abierto/cerrado), map.js (mapa 3D), scroll.js, env.js
data/trabajos.json  piezas de la galería
img/                fotos optimizadas (WebP) y logotipos en SVG
assets/             fotos de origen (capturas de 1102 px) y referencias del logo
scripts/            optimizar-imagenes.py
fonts/              Big Shoulders (titulares) y Archivo (texto), licencia OFL, servidas desde aquí
_headers            caché y cabeceras de seguridad para Cloudflare Pages
```

## Publicar en Cloudflare Pages

1. En Cloudflare: Workers & Pages → Create → Pages → Connect to Git y elige este repositorio y la rama.
2. Framework preset: **None**. Build command: **vacío**. Build output directory: **`/`**.
3. Save and Deploy. Cada push a la rama vuelve a publicar.

Mientras sea demo, `index.html` lleva `<meta name="robots" content="noindex">`. **Al publicar de verdad:**

- Quita esa línea de `index.html`.
- Cambia `https://samaruc.pages.dev/` por el dominio final en `og:url`, `og:image` y el JSON-LD (están en el `<head>` de `index.html`). La vista previa de WhatsApp usa `og-image.jpg`.
- Los enlaces a la ficha de Google son una búsqueda en Google Maps («Tattoo Samaruc Catarroja»). Cámbialos por el enlace exacto de la ficha: busca `google.com/maps` en `index.html`.

## Añadir trabajos a la galería

1. Copia la foto a `assets/trabajos/` con un nombre corto y sin espacios, por ejemplo `12-koi-brazo-japones.jpg`.
2. Ejecuta `python3 scripts/optimizar-imagenes.py` (necesita Pillow: `pip install pillow`). Crea `img/trabajos/12-koi-brazo-japones-480.webp`, `-800`, `-1200` y `-1600`.
3. Abre `data/trabajos.json`, copia un bloque y cambia los datos:
   - `archivo`: la ruta dentro de `assets/` sin extensión (`trabajos/12-koi-brazo-japones`).
   - `numero`, `titulo`, `zona` y `estilo`: forman el pie («Nº 12 — Koi · japonés · brazo»).
   - `estilos`: los filtros donde sale (`japones`, `neotradicional`, `realismo`, `biomecanico`, `lettering`). El filtro «Color» sale de `"color": "color"`; si no, pon `"negro y gris"`.
   - `enlace`: la publicación de Instagram. `alt`: una frase que describa la foto.
4. El orden del archivo es el orden de la galería.

**Fotos originales:** cuando lleguen, ponlas en `assets/` con el mismo nombre de archivo y vuelve a ejecutar el script con `--force`. No hay que tocar el HTML ni el JSON.

## Pendiente (placeholders visibles en la página)

| Placeholder | Dónde | Qué falta |
| --- | --- | --- |
| `[WHATSAPP]` | Visítanos y Pide tu cita | Número. Ponlo en `data-whatsapp="34600000000"` de `<section id="cita">` (aparece el botón «Enviar por WhatsApp») y en la lista de contacto. |
| `[AÑO]` | Nuestra historia | Año de apertura. |
| Nuestra historia | El estudio | Texto pendiente de que Abel lo apruebe, sobre todo la frase de la DANA. Está sola en `<p class="story__dana">`: se puede borrar entera sin romper nada. |
| `[SEÑAL]` | Cómo trabajamos y Preguntas | Si se pide señal, cuánto y cómo. |
| `[RETOQUE]` | Cómo trabajamos | Si el retoque está incluido y en qué plazo. |
| `[POLÍTICA DE MENORES]` | Pide tu cita (piercing) y Preguntas | Edad mínima, documentación y quién debe acompañar. |
| `[EDAD MÍNIMA]` | Piercing y Preguntas | Desde qué edad ponen pendientes a bebés y niños. |
| `[MATERIALES]` | Piercing | Materiales de la joyería (titanio, acero quirúrgico, oro…). |
| `[CONFIRMAR]` | Piercing y Preguntas | Que las revisiones hasta el alta siguen siendo gratis; qué pasa después del piercing; que se puede traer un diseño propio. |
| `[BIO DE ABEL]` | Abel | Dos o tres frases sobre su trayectoria. |
| `[TROFEOS]` | Abel | Premios o convenciones (solo si son reales). |
| Aviso legal y Privacidad `[PENDIENTE]` | Footer | Textos legales y sus páginas. |
| Foto de Abel | Abel | Retrato (encuadre 4:5). Ahora sale su puesto de trabajo. |
| Foto de Karol | Piercing | Retrato (encuadre 4:5). Ahora sale un marco con el emblema. |
| Fotos originales | Toda la web | Las de ahora son capturas de Instagram y Google a 1102 px. |
| Permisos de imagen | Piercing y trabajos | Confirmar que todas las personas que salen en las fotos son mayores de edad y dan permiso para la web (por ejemplo, el nostril de madre e hija). |
| Reseñas | Opiniones | Extractos reales de Google (solo se corrigieron erratas). Revisar antes de publicar. |
| Precios de piercing | Piercing | Si Karol los pasa, se añaden como «desde» en la lista. |

## Notas técnicas

- **Librerías por CDN** (versiones fijas, en `index.html` y `js/map.js`): GSAP 3.15.1 con ScrollTrigger y SplitText, Lenis 1.3.30 y MapLibre GL 5.24.1. El mapa usa las teselas de OpenFreeMap (sin clave ni cuenta).
- **Hero** (`js/hero.js`): WebGL con un precálculo único de las líneas (diferencia de dos desenfoques gaussianos: da un solo trazo por línea, como un calco) y de los ruidos; en cada fotograma solo se mezclan capas, a 1,5× como máximo. Si no hay WebGL, si el usuario pide menos movimiento, si el equipo es modesto o si va lento, usa cuatro fotogramas hechos con canvas 2D.
  - Para probar un modo: `?hero=webgl` o `?hero=fallback` al final de la URL.
  - El efecto se limita al contorno del tatuaje (`TATTOO`, al principio de `js/hero.js`). Si cambias la foto del hero, redibuja ese contorno y revisa `POS_Y` (el encuadre vertical, igual que en el CSS).
  - iOS no informa del número real de núcleos (`navigator.hardwareConcurrency` devuelve 2 en iPhone), así que allí no se aplica la regla de «4 núcleos o menos» y se vigilan los fps en directo: si va lento, baja la resolución y, si hace falta, pasa a los fotogramas.
- **Primera visita:** el preloader sale una vez por sesión (`sessionStorage`) y se puede saltar.
- **Movimiento reducido:** sin fijados ni parallax, reseñas quietas y el hero por pasos (con botones).
- **Pide tu cita** no envía nada a ningún servidor: compone el mensaje y lo abre en WhatsApp o lo copia para pegarlo en Instagram.
