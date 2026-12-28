# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "rasterio", "scipy", "pillow"]
# ///
"""Build equirectangular terrain pyramids from Natural Earth I 10m with drainages.

uv run scripts/terrain.py /path/to/NE1_HR_LC_SR_W_DR.tif
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.windows import Window
from scipy.ndimage import distance_transform_edt, maximum_filter

DEST = Path(__file__).resolve().parents[1] / "public" / "terrain"
SIZE, GUTTER = 900, 4  # must match src/rendering/globe/terrain.ts
HALO = 96  # extra neighbors for the shoreline calculations


def mix(a, b, weight):
    return a + (np.asarray(b, dtype=np.float32) - a) * weight[..., None]


def palette(rgb, scale):
    # Match the Incarta atlas's elevation shading, warm lowlands and coastal shelf.
    r, g, b = rgb.astype(np.float32)
    blue = b - r
    land = blue < 38
    # Natural Earth's river strokes are already antialiased. A mixed bank
    # pixel can be bluer than its red channel without being snow. Restrict
    # the transition to water and its immediate neighbors to preserve ice.
    bank = maximum_filter(~land, size=3)
    coverage = np.where(bank, np.clip(blue / 60, 0, 1), 0)
    green = np.clip((g - r + 6) / 30, 0, 1)
    snow = np.where(bank, 0, np.clip((blue + 2) / 14, 0, 1))
    terrain = mix([222, 174, 98], [87, 152, 89], green) + ((g - 219) * 1.45)[..., None]
    terrain = mix(terrain, [238, 239, 218], snow)
    water = mix([20, 97, 163], [49, 180, 190], np.clip(.23 + (g - 170) / 66, 0, 1))
    if land.any() and not land.all():
        inland = (distance_transform_edt(land).astype(np.float32) - 1) / scale
        depth = (distance_transform_edt(~land).astype(np.float32) - 1) / scale
        # Narrow rivers stay blue so they cannot be mistaken for game borders.
        coast = maximum_filter(depth, size=11) > 2 / scale
        terrain = mix(terrain, [255, 220, 145], .38 * coast * np.exp(-inland / 1.7))
        water = mix(water, [110, 224, 202], .7 * coast * np.exp(-depth / 7))
        water = mix(water, [255, 241, 184], .65 * coast * np.clip(1 - depth * 1.8, 0, 1))
    return np.clip(mix(terrain, water, coverage), 0, 255).astype(np.uint8)


def build(job):
    columns, x, y = job
    width = columns * SIZE
    extent = SIZE + 2 * HALO
    # Read neighboring pixels across the antimeridian as well as internal edges.
    left, top = x * SIZE - HALO, y * SIZE - HALO
    start, end = max(0, top), min(width // 2, top + extent)
    with rasterio.open(sys.argv[1]) as src:
        step = src.width / width
        assert src.width == src.height * 2 and step >= 1

        def read(i, n):
            return src.read([1, 2, 3], window=Window(i * step, start * step, n * step,
                            (end - start) * step), out_shape=(3, end - start, n),
                            resampling=Resampling.average)

        offset = left % width
        count = min(extent, width - offset)
        data = read(offset, count)
        if count < extent:
            data = np.concatenate([data, read(0, extent - count)], axis=2)
    data = np.pad(data, ((0, 0), (start - top, top + extent - end), (0, 0)), mode="edge")
    trim = HALO - GUTTER
    rgb = palette(data, width / 4096)[trim:-trim, trim:-trim]
    Image.fromarray(rgb).save(DEST / str(columns) / f"{x}-{y}.webp", quality=87, method=4)


if __name__ == "__main__":
    for level in (12, 24):
        (DEST / str(level)).mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(build, ((level, i, j) for j in range(level // 2) for i in range(level))))
        print(f"Built {level * SIZE} × {level * SIZE // 2}", flush=True)
