"""White templates for the FSLTL business aircraft: the house paint (red and
grey stripes, dark nacelles and fin) goes, panel detail and windows stay.

blender -b --factory-startup --python blender/biz_template.py -- <in dir> <out dir>
"""
import bpy, glob, os, re, sys
import numpy as np

src, dst = (os.path.abspath(a) for a in sys.argv[sys.argv.index("--") + 1:])
os.makedirs(dst, exist_ok=True)
WHITE = 230 / 255


def grow(m, r=2):
    for _ in range(r):
        m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    return m


for path in sorted(glob.glob(src + "/*.png")):
    n = os.path.basename(path).lower()
    if "livery" in n or "decal" in n or "details" in n:
        continue  # decal layers are blanked by build-fsltl.mjs
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    rgb = px[..., :3]
    lum, sat = rgb.mean(-1) * 255, (rgb.max(-1) - rgb.min(-1)) * 255
    top = 1 - (np.arange(h)[:, None] + 0.5) / h  # 0 at the top of the picture
    left = (np.arange(w)[None, :] + 0.5) / w
    if "da62" in n:
        # Blue house paint and the light grey skin both become white; the far
        # model is flat colour.
        blue = rgb[..., 2] - rgb[..., 0] > 0.2
        if "lod6" in n:
            rgb[...] = WHITE
        else:
            skin = (lum > 170) & (sat < 25)
            rgb[skin] = np.minimum(rgb[skin] * (WHITE * 255 / 202), 0.96)
            rgb[grow(blue, 2)] = WHITE
    elif "208b" in n:
        if "_x6_" in n:
            glass = lum < 95
            rgb[...] = WHITE
            rgb[glass] = 0.1
    elif "lod" not in n:
        flat = {"kingair350i_airframe_tail": 26, "kingair350i_airframe_engines": 30}
        lvl = next((v for k, v in flat.items() if k in n), None)
        paint = grow(np.abs(lum - lvl) < 5, 2) if lvl else np.zeros((h, w), bool)
        rgb[paint] = WHITE
    elif "kingair" in n:
        glass = (np.abs(lum - 170) < 12) & (sat < 8) & (top > 0.3)
        rgb[...] = WHITE
        rgb[glass] = 0.1
    elif "tbm" in n:
        glass = (lum < 120) & (sat < 12) & (top > 0.6) & (top < 0.695) & (left > 0.2) & (left < 0.79)
        rgb[...] = WHITE
        rgb[glass] = 0.1
    else:
        rgb[(lum > 45)] = WHITE
    out = bpy.data.images.new("T", w, h, alpha=True)
    px[..., 3] = 1
    out.pixels.foreach_set(px.ravel())
    out.filepath_raw = os.path.join(dst, re.sub(r"(?i)\.png\.png$", ".png", os.path.basename(path)))
    out.file_format = "PNG"
    out.save()
    print("TEMPLATE", n)
