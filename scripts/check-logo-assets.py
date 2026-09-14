#!/usr/bin/env python3
"""Regression checks for PIU browser and launcher artwork geometry."""

from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]


def alpha_bounds(path: Path) -> tuple[Image.Image, tuple[int, int, int, int]]:
    image = Image.open(path).convert("RGBA")
    bounds = image.getchannel("A").getbbox()
    if bounds is None:
        raise AssertionError(f"{path} contains no visible artwork")
    return image, bounds


for size in (16, 32, 48, 64):
    filename = "favicon.png" if size == 64 else f"favicon-{size}.png"
    image, bounds = alpha_bounds(ROOT / "public" / filename)
    assert image.size == (size, size), f"{filename} has the wrong dimensions"
    assert image.getpixel((0, 0))[3] == 0, f"{filename} must have transparent corners"
    fill = max(bounds[2] - bounds[0], bounds[3] - bounds[1]) / size
    assert fill >= 0.9, f"{filename} has excessive transparent padding ({fill:.1%})"
    centre_x = (bounds[0] + bounds[2]) / 2
    centre_y = (bounds[1] + bounds[3]) / 2
    assert abs(centre_x - size / 2) <= 1, f"{filename} artwork is horizontally off-centre"
    assert abs(centre_y - size / 2) <= 1, f"{filename} artwork is vertically off-centre"

for filename, size in (
    ("apple-touch-icon.png", 180),
    ("icons/icon-192.png", 192),
    ("icons/icon-512.png", 512),
    ("icons/icon-maskable-512.png", 512),
):
    image = Image.open(ROOT / "public" / filename).convert("RGB")
    assert image.size == (size, size), f"{filename} has the wrong dimensions"
    background = Image.new("RGB", image.size, image.getpixel((0, 0)))
    bounds = ImageChops.difference(image, background).getbbox()
    assert bounds is not None, f"{filename} contains no visible artwork"
    centre_x = (bounds[0] + bounds[2]) / 2
    centre_y = (bounds[1] + bounds[3]) / 2
    assert abs(centre_x - size / 2) <= size * 0.02, f"{filename} artwork is horizontally off-centre"
    assert abs(centre_y - size / 2) <= size * 0.02, f"{filename} artwork is vertically off-centre"

share = Image.open(ROOT / "public" / "og-piu.png")
assert share.size == (1200, 630), "og-piu.png must remain 1200×630"
print("Logo asset geometry checks passed.")