# /// script
# requires-python = ">=3.11"
# dependencies = ["resvg-py==0.5.0"]
# ///
"""Render SVGs on a light canvas. Hugo publishes only cards selected by a page."""
from base64 import b64encode
from pathlib import Path

from resvg_py import svg_to_bytes

images = Path("static/images")
for source in images.rglob("*.svg"):
    target = Path(".tmp/og") / source.relative_to(images).with_suffix(".png")
    target.parent.mkdir(parents=True, exist_ok=True)
    data = b64encode(source.read_bytes()).decode("ascii")
    # SVG image placement preserves the source aspect ratio, including wide banners.
    canvas = f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
        width="1200" height="630">
        <image width="1200" height="630" xlink:href="data:image/svg+xml;base64,{data}"/>
    </svg>'''
    png = svg_to_bytes(svg_string=canvas, background="#faf4ed")
    if not target.exists() or target.read_bytes() != png:
        target.write_bytes(png)
