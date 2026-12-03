#!/usr/bin/env python3
"""
Optimiza las fotos de assets/ para la web.

Lee:     assets/trabajos/*, assets/piercing/*, assets/estudio/*   (JPG, JPEG, PNG, WEBP)
Escribe: img/<carpeta>/<nombre>-<ancho>.webp   para los anchos 480, 800, 1200 y 1600

Los nombres de salida son siempre los mismos, aunque la foto de origen sea más
pequeña que el ancho pedido (en ese caso se guarda a su tamaño real, sin ampliar).
Así, cuando lleguen las fotos originales en alta resolución, basta con
sustituirlas en assets/ (mismo nombre de archivo) y volver a ejecutar:

    python3 scripts/optimizar-imagenes.py

No hace falta tocar el HTML ni data/trabajos.json.

Requisitos: Python 3.9+ y Pillow (pip install pillow).
Opciones:   --force  vuelve a generar todo aunque ya exista.
"""
from __future__ import annotations

import sys
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:  # pragma: no cover
    sys.exit("Falta Pillow: pip install pillow")

RAIZ = Path(__file__).resolve().parent.parent
ORIGEN = RAIZ / "assets"
DESTINO = RAIZ / "img"
CARPETAS = ("trabajos", "piercing", "estudio")
ANCHOS = (480, 800, 1200, 1600)
CALIDAD = 80
EXTENSIONES = {".jpg", ".jpeg", ".png", ".webp"}


def procesar(ruta: Path, salida: Path, forzar: bool) -> int:
    hechos = 0
    with Image.open(ruta) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        for ancho in ANCHOS:
            destino = salida / f"{ruta.stem}-{ancho}.webp"
            if destino.exists() and not forzar and destino.stat().st_mtime >= ruta.stat().st_mtime:
                continue
            w = min(ancho, im.width)
            h = round(im.height * w / im.width)
            copia = im if w == im.width else im.resize((w, h), Image.LANCZOS)
            copia.save(destino, "WEBP", quality=CALIDAD, method=6)
            hechos += 1
    return hechos


def main() -> None:
    forzar = "--force" in sys.argv
    total = 0
    for carpeta in CARPETAS:
        entrada = ORIGEN / carpeta
        if not entrada.is_dir():
            continue
        salida = DESTINO / carpeta
        salida.mkdir(parents=True, exist_ok=True)
        for ruta in sorted(entrada.iterdir()):
            if ruta.suffix.lower() in EXTENSIONES:
                n = procesar(ruta, salida, forzar)
                total += n
                print(f"{'·' if n == 0 else '✓'} {carpeta}/{ruta.name}" + (f"  ({n} tamaños)" if n else "  (sin cambios)"))
    print(f"\nListo: {total} archivos generados en {DESTINO.relative_to(RAIZ)}/")


if __name__ == "__main__":
    main()
