"""Wisconsin's relief for the map — a curation tool, run deliberately.

Downloads elevation for the state from the Terrain Tiles open dataset on AWS
(Mapzen "terrarium" encoding; in the United States the elevations are the
USGS 3D Elevation Program's, public domain), draws the Great Lakes flat,
shades the land with one light from the north-west, and writes one image the
map lays between the basemap and the pins and multiplies over the basemap
(mix-blend-mode):

    web/public/map/relief.webp   greyscale shade; white is flat ground and water
    web/src/relief.json          the image's corner coordinates

The image is the tile mosaic uncropped, so its corners are tile corners and a
linear stretch in Web Mercator places every pixel exactly. Flat ground and
open water come out white, which a multiply leaves untouched. Wisconsin is
low country (595 to 1,951 feet), so the slopes are exaggerated before shading:
this is a picture of where the ridges and valleys are, not a measurement of
how steep they are.

Nothing in the pipeline reads either file; re-run only to change the look.

    python scripts/terrain.py
"""
from __future__ import annotations

import io
import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np
import requests
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_IMAGE = ROOT / "web" / "public" / "map" / "relief.webp"
OUT_BOUNDS = ROOT / "web" / "src" / "relief.json"
CACHE = ROOT / ".cache" / "terrain-elevation.npy"
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"

ZOOM = 9  # ~215 m a pixel at 45° N: valleys a kilometre wide still read
WEST, EAST, SOUTH, NORTH = -93.0, -86.2, 42.4, 47.4  # validation #11's box
EXAGGERATION = 9.0
AZIMUTH, ALTITUDE = 315.0, 45.0  # light from the north-west, the map convention
STRENGTH = 2.3  # how fast shade builds with slope
MAX_SHADE = 0.5
QUALITY = 62
LAKE_LEVEL = 176.0  # metres: Lake Michigan's surface; lake beds are drawn flat
FLOOR = 0.035  # shade weaker than this is dropped, so flat land is truly clear


def tile_xy(lng: float, lat: float, z: int) -> tuple[int, int]:
    n = 2**z
    x = int((lng + 180.0) / 360.0 * n)
    y = int((1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n)
    return x, y


def tile_corner(x: int, y: int, z: int) -> tuple[float, float]:
    """(lat, lng) of a tile's north-west corner."""
    n = 2**z
    lng = x / n * 360.0 - 180.0
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    return lat, lng


def main() -> None:
    x0, y0 = tile_xy(WEST, NORTH, ZOOM)
    x1, y1 = tile_xy(EAST, SOUTH, ZOOM)
    cols, rows = x1 - x0 + 1, y1 - y0 + 1
    # As the scrapers do: the download is always written to the gitignored
    # cache and only read back when CHEESE_CENSUS_CACHE is set.
    if os.environ.get("CHEESE_CENSUS_CACHE") and CACHE.exists():
        elevation = np.load(CACHE)
    else:
        elevation = np.zeros((rows * 256, cols * 256), dtype=np.float32)
        session = requests.Session()
        session.headers["User-Agent"] = "python-requests (map relief build)"
        for ty in range(y0, y1 + 1):
            for tx in range(x0, x1 + 1):
                response = session.get(URL.format(z=ZOOM, x=tx, y=ty), timeout=60)
                if response.status_code != 200:
                    sys.exit(f"TERRAIN FAILED: HTTP {response.status_code} for tile {ZOOM}/{tx}/{ty}")
                rgb = np.asarray(Image.open(io.BytesIO(response.content)).convert("RGB"), dtype=np.float32)
                metres = rgb[..., 0] * 256.0 + rgb[..., 1] + rgb[..., 2] / 256.0 - 32768.0
                elevation[(ty - y0) * 256 : (ty - y0 + 1) * 256, (tx - x0) * 256 : (tx - x0 + 1) * 256] = metres
                time.sleep(0.05)
            print(f"  row {ty - y0 + 1} of {rows}")

        CACHE.parent.mkdir(exist_ok=True)
        np.save(CACHE, elevation)

    # The tiles carry a few wild no-data values and some lake-bed depths.
    # Nothing here lies below Lake Michigan's surface, and nothing in
    # Wisconsin stands above 595 m (Timms Hill).
    elevation = np.clip(elevation, LAKE_LEVEL, 700.0)
    # A light 1-2-1 blur on each axis takes out survey stripes before shading.
    for axis in (0, 1):
        elevation = (
            np.roll(elevation, 1, axis) + 2.0 * elevation + np.roll(elevation, -1, axis)
        ) / 4.0

    north, west = tile_corner(x0, y0, ZOOM)
    south, east = tile_corner(x1 + 1, y1 + 1, ZOOM)

    # Ground size of a pixel shrinks toward the pole; one value per row.
    n = 2**ZOOM
    ys = (np.arange(rows * 256) + 0.5) / 256.0 + y0
    lat = np.arctan(np.sinh(np.pi * (1 - 2 * ys / n)))
    metres_per_pixel = (40075016.686 / (n * 256)) * np.cos(lat)

    dz_dy, dz_dx = np.gradient(elevation * EXAGGERATION)
    dz_dx /= metres_per_pixel[:, None]
    dz_dy /= metres_per_pixel[:, None]
    slope = np.arctan(np.hypot(dz_dx, dz_dy))
    aspect = np.arctan2(dz_dy, -dz_dx)
    zenith = math.radians(90.0 - ALTITUDE)
    azimuth = math.radians((360.0 - AZIMUTH + 90.0) % 360.0)
    shaded = np.cos(zenith) * np.cos(slope) + np.sin(zenith) * np.sin(slope) * np.cos(azimuth - aspect)

    # Shade only, relative to flat ground: the map multiplies this image over
    # the basemap, so white (flat land, lit slopes, water) changes nothing and
    # grey darkens. An opaque greyscale image is a fifth the size of the same
    # shading carried in an alpha channel.
    shade = np.clip((math.cos(zenith) - shaded) * STRENGTH, 0.0, MAX_SHADE)
    shade = np.where(shade < FLOOR, 0.0, shade)
    grey = np.round((1.0 - shade) * 255).astype(np.uint8)

    OUT_IMAGE.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(grey, "L").save(OUT_IMAGE, "WEBP", quality=QUALITY, method=6)
    OUT_BOUNDS.write_text(
        json.dumps(
            {
                "bounds": [[round(south, 6), round(west, 6)], [round(north, 6), round(east, 6)]],
                "width": cols * 256,
                "height": rows * 256,
                "zoom": ZOOM,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(
        f"OK  {cols}x{rows} tiles -> {OUT_IMAGE.relative_to(ROOT)} "
        f"({OUT_IMAGE.stat().st_size / 1024:.0f} KB), elevation "
        f"{elevation.min():.0f} to {elevation.max():.0f} m"
    )


if __name__ == "__main__":
    main()
