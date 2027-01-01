"""Reference geometry for the FSLTL business aircraft (work/ref/<type>.json):
nose, fuselage, fin outline, frames and the engine / wing zones posmap.py sorts
faces by. The zones are measured by hand from the models' own dimensions.

blender -b --factory-startup --python blender/bizref.py -- <parts dir> <ref.json>
"""
import bpy, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import scene

parts, out = sys.argv[sys.argv.index("--") + 1:]
kind = os.path.splitext(os.path.basename(out))[0].replace("fsltl-", "")
BODY = dict(S0=-1.0, W=18.0, Z0=-2.0, H=7.0)
PLAN = dict(S0=-1.0, W=18.0, Z0=-9.5, H=19.0)
PPM = 100
CFG = {
    "c25c": dict(engine=[dict(key="_engine_"), dict(key="_lod4_", ax0=0.95, ax1=1.95, s0=9.05, s1=12.2, z0=0.75, z1=2.0)],
                 plan=[dict(key="_wing_", ax0=0.95), dict(key="_lod4_", ax0=0.95, s1=9.7, z1=0.65)], wing=dict(s0=6.9, s1=9.4, tip=7.7)),
    "b350": dict(engine=[dict(key="_engines_"), dict(key="_lod6_", ax0=2.15, ax1=3.3, s1=6.75, z1=0.45)],
                 plan=[dict(key="_wings_", ax0=1.0), dict(key="_lod6_", ax0=1.0, s1=7.0)], wing=dict(s0=4.0, s1=6.5, tip=8.78)),
    "tbm9": dict(engine=[], plan=[dict(ax0=0.75, s1=6.3)], wing=dict(s0=3.9, s1=5.6, tip=6.42)),
    # Tip tanks and nacelles take the engine artwork.
    "lj25p": dict(engine=[dict(ax0=4.6), dict(ax0=0.8, ax1=2.0, s0=7.8, z0=0.05, z1=1.0)],
                  plan=[dict(ax0=0.8, ax1=4.6, z1=0.4)], wing=dict(s0=6.0, s1=9.7, tip=4.6)),
}[kind]

objs = scene.load_parts(parts)
nose = min((o.matrix_world @ v.co).y for o in objs for v in o.data.vertices)
V = np.array([tuple(o.matrix_world @ v.co) for o in objs for v in o.data.vertices])
S = V[:, 1] - nose
L = float(S.max())
near = np.abs(V[:, 0]) < 0.5
mid = V[near & (S > 0.42 * L) & (S < 0.52 * L), 2]
scene.setup_render(res=(int(BODY["W"] * PPM), int(BODY["H"] * PPM)))
bpy.context.scene.render.film_transparent = True
cam = scene.camera("port", (60, nose + BODY["S0"] + BODY["W"] / 2, BODY["Z0"] + BODY["H"] / 2),
                   (0, nose + BODY["S0"] + BODY["W"] / 2, BODY["Z0"] + BODY["H"] / 2), ortho=BODY["W"])
png = os.path.abspath(os.path.splitext(out)[0] + ".png")
scene.render(cam, png)
im = bpy.data.images.load(png)
a = np.array(im.pixels[:]).reshape(im.size[1], im.size[0], 4)[:, :, 3] > 0.5
# Crown and belly at mid cabin, clear of antennas: the median silhouette edge.
cols = a[:, int((0.42 * L + 1) * PPM):int((0.52 * L + 1) * PPM)]
crown = float(np.median([np.nonzero(c)[0].max() for c in cols.T])) / PPM + BODY["Z0"]
fin_top = float(V[(np.abs(V[:, 0]) < 0.3) & (S > 0.7 * L), 2].max())
prof = []
for zc in np.arange(crown + 0.25, fin_top - 0.05, 0.08):
    c = [x / PPM + BODY["S0"] for x in np.nonzero(a[int((zc - BODY["Z0"]) * PPM)])[0]]
    c = [s for s in c if s > 0.68 * L]
    if c:
        prof.append([round(float(zc), 3), round(min(c), 3), round(max(c), 3)])


def boxof(m):
    p = V[m]
    return dict(s0=round(float((p[:, 1] - nose).min()), 3), s1=round(float((p[:, 1] - nose).max()), 3),
                z0=round(float(p[:, 2].min()), 3), z1=round(float(p[:, 2].max()), 3)) if len(p) else None


ax = np.abs(V[:, 0])
eng = {"c25c": (ax > 0.95) & (ax < 1.9) & (S > 9) & (V[:, 2] > 0.7) & (V[:, 2] < 2.0), "b350": (ax > 2.2) & (ax < 3.0) & (V[:, 2] < 0.45) & (S < 6.7),
       "tbm9": ax < 0, "lj25p": (ax > 0.8) & (ax < 2.0) & (S > 7.8) & (V[:, 2] > 0.05) & (V[:, 2] < 1.0)}[kind]
geom = dict(kind=kind, L=round(L, 3), crown=round(crown, 3), belly=round(float(np.median(mid)), 3), finLE=min(p[1] for p in prof),
            finTE=max(p[2] for p in prof), finTop=round(fin_top, 3), finProfile=prof, engine=boxof(eng),
            tank=boxof(ax > 4.6) if kind == "lj25p" else None, wing=CFG["wing"], sharklet=None, jet=True, islands=kind == "c25c", atlas=True,
            zones=dict(engine=CFG["engine"], plan=CFG["plan"]))
json.dump(dict(BODY, nose_y=float(nose), ppm=PPM, geom=geom, frames=dict(body=BODY, engine=BODY, plan=PLAN)), open(out, "w"), indent=1)
print("GEOM", kind, {k: geom[k] for k in ("L", "crown", "finLE", "finTE", "finTop", "engine", "tank")}, prof[::4])
