"""Composite a livery from position maps (blender/posmap.py) and side-view
artwork (scripts/render-art.mjs): no baking, plain image maths.

For every covered texel: look up the artwork at its (s, z), port or
starboard image by side, and paint it over the template keeping the
template's shading:  result = mix(base, art * base / white, art.alpha).
Texels no mesh covers keep the template.

blender -b --factory-startup --python blender/composite.py -- <posmap dir> <template dir> <art dir> <out dir> [white]
"""
import bpy, glob, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import scene

args = sys.argv[sys.argv.index("--") + 1:]
pos_dir, tpl_dir, art_dir, out_dir = args[:4]
white = float(args[4]) if len(args) > 4 else 0.92
min_size = int(args[5]) if len(args) > 5 else 0  # upscale small templates
upscale = re.compile(args[6] if len(args) > 6 else "")  # only these
os.makedirs(out_dir, exist_ok=True)
templates = scene.texture_from(tpl_dir)

# Artwork layer per texture: engines and sharklets overlap the fuselage in
# side view, so they have their own artwork in the same frame.
LAYERS = [("cowling", "engine"), ("engines", "engine"), ("sharklets", "sharklet"), ("", "body")]


def load(path, colorspace):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = colorspace
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def sample(art, u, v):
    """Bilinear lookup of art (h, w, 4) at frame coords u, v in [0, 1]."""
    h, w = art.shape[:2]
    x = np.clip(u * (w - 1), 0, w - 1.001)
    y = np.clip(v * (h - 1), 0, h - 1.001)
    x0 = x.astype(np.int32); y0 = y.astype(np.int32)
    fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    a = art[y0, x0] * (1 - fx) + art[y0, x0 + 1] * fx
    b = art[y0 + 1, x0] * (1 - fx) + art[y0 + 1, x0 + 1] * fx
    out = a * (1 - fy) + b * fy
    inside = (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)
    out[~inside] = 0
    return out


# Glass painted on the skin (Learjet 25): boxes in the texture, as fractions
# (left, top, right, bottom). Dark texels inside keep the template and get a
# light frame, so the windows stay visible on dark paint.
GLASS = {"ailear25": [(0.014, 0.01, 0.228, 0.192), (0.357, 0.214, 0.497, 0.24), (0.528, 0.896, 0.711, 0.93)]}
for k in ("a319_cfm", "a320_cfm", "a320_cfml", "a321s_cfm"):  # cockpit windows
    GLASS["faib_%s_t" % k] = [(0.722, 0.366, 0.906, 0.412), (0.03, 0.637, 0.148, 0.678)]
GLASS["faib_737_800_t"] = [(0.008, 0.608, 0.15, 0.666), (0.14, 0.665, 0.28, 0.73)]
GLASS["osp_atr_72_500_t"] = [(0.303, 0.027, 0.373, 0.047), (0.62, 0.027, 0.692, 0.047), (0.49, 0.001, 0.641, 0.06)]
keep_glass = "glass" in args


def glass_masks(key, base):
    h, w = base.shape[:2]
    lum = base[..., :3].mean(-1)
    m = np.zeros((h, w), bool)
    for x0, y0, x1, y1 in GLASS[key]:
        box = np.s_[int((1 - y1) * h):int((1 - y0) * h), int(x0 * w):int(x1 * w)]
        m[box] = lum[box] < (0.5 if "lear" in key else 0.65)
    ring = m.copy()
    for _ in range(max(1, w // 800)):
        ring = ring | np.roll(ring, 1, 0) | np.roll(ring, -1, 0) | np.roll(ring, 1, 1) | np.roll(ring, -1, 1)
    return m, ring & ~m


art_cache = {}


def art(layer, side):
    k = (layer, side)
    if k not in art_cache:
        p = os.path.join(art_dir, "%s_%s.png" % (layer, side))
        art_cache[k] = load(p, "sRGB") if os.path.exists(p) else None
    return art_cache[k]


for pos_path in sorted(glob.glob(os.path.join(pos_dir, "*.png"))):
    key = scene.norm(pos_path)
    layer = next(l for m, l in LAYERS if m in key)
    port, stbd = art(layer, "port"), art(layer, "stbd")
    tpl = templates(key)
    if port is None or tpl is None:
        print("SKIP", key, "no artwork" if port is None else "no template")
        continue
    # Position maps may be baked smaller than the template; positions are
    # smooth across each UV island, so scaling them up is exact enough.
    tpl_img = bpy.data.images.load(tpl.filepath)
    if tpl_img.size[0] < min_size and upscale.search(key):
        tpl_img.scale(min_size, min_size)
    w, h = tpl_img.size
    pimg = bpy.data.images.load(pos_path)
    pimg.colorspace_settings.name = "Non-Color"
    if tuple(pimg.size) != (w, h):
        pimg.scale(w, h)
    pos = np.empty(w * h * 4, dtype=np.float32)
    pimg.pixels.foreach_get(pos)
    bpy.data.images.remove(pimg)
    pos = pos.reshape(h, w, 4)
    base = np.empty(w * h * 4, dtype=np.float32)
    tpl_img.pixels.foreach_get(base)
    bpy.data.images.remove(tpl_img)
    base = base.reshape(h, w, 4)

    flat_pos = pos.reshape(-1, 4)
    idx = np.flatnonzero(flat_pos[:, 3] > 0.5)
    # B: 1 port / 0 starboard; on shared atlases engine texels are tagged
    # 0.375 port / 0.625 starboard and take the engine artwork.
    u, v, b = flat_pos[idx, 0], flat_pos[idx, 1], flat_pos[idx, 2]
    plan = np.abs(b - 0.5) < 0.03  # wings: plan-view artwork, no side
    eng = (b > 0.25) & (b < 0.75) & ~plan
    side = np.where(eng, b < 0.5, b > 0.5)
    a = np.where(side[:, None], sample(port, u, v), sample(stbd, u, v))
    e_port, e_stbd = art("engine", "port"), art("engine", "stbd")
    if eng.any() and e_port is not None:
        ae = np.where(side[eng][:, None], sample(e_port, u[eng], v[eng]), sample(e_stbd, u[eng], v[eng]))
        a[eng] = ae
    if plan.any():
        p_art = art("plan", "port")
        a[plan] = sample(p_art, u[plan], v[plan]) if p_art is not None else 0
    flat_base = base.reshape(-1, 4)
    b_lin = to_linear(flat_base[idx, :3])
    paint = to_linear(a[:, :3]) * b_lin / white
    alpha = a[:, 3:4]
    if GLASS.get(key) and keep_glass:
        glass, ring = (x.ravel()[idx] for x in glass_masks(key, base))
        alpha = np.where(glass[:, None], 0, alpha)
        b_lin = np.where(glass[:, None], b_lin * 1.5, b_lin)
        paint = np.where(ring[:, None], 0.45, paint)
    flat_base[idx, :3] = to_srgb(b_lin * (1 - alpha) + paint * alpha)
    if "livery_albd" in key:
        # A decal sheet (FBW / Asobo neo): show only what the artwork paints,
        # so the house decals of the base livery disappear.
        flat_base[:, 3] = 0.0
        flat_base[idx, 3] = alpha[:, 0]
    else:
        flat_base[:, 3] = 1.0

    out = bpy.data.images.new("OUT_" + key, w, h, alpha="livery_albd" in key)
    out.pixels.foreach_set(flat_base.ravel())
    out.filepath_raw = os.path.join(out_dir, key + ".png")
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)
    print("SAVED", key, "%d texels painted" % len(idx))
