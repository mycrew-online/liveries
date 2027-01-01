// Reference geometry (work/ref/<type>.json + .png) for FSLTL types, on the CPU:
// no Blender, no GPU, so it can run while the sim does. Same output as
// blender/bizref.py, which measured the first four business aircraft.
//
//   node scripts/bizref.mjs fsltl-208b [fsltl-da62 ...]
//
// zones sort faces for posmap.py: engine art, plan (wing) art, everything else
// is body. Airliners have no plan art, so their wings keep the template.
// air: drawn with the airliner designs, scaled from the A320's fuselage height;
// word and dorsal (title spot, dorsal fin length) are in A320 metres.
import { writeFileSync } from "node:fs";
import { load, png, view } from "./silhouette.mjs";

const SMALL = { body: { S0: -1, W: 18, Z0: -2, H: 7 }, plan: { S0: -1, W: 18, Z0: -9.5, H: 19 } };
const AIR = { body: { S0: -1, W: 48, Z0: -4.5, H: 18 }, plan: { S0: -1, W: 48, Z0: -19, H: 38 } };
const A320 = 4.14; // fuselage height the airliner designs are drawn for
const CFG = {
  "fsltl-208b": { kind: "208b", keys: /body_albd|wing_albd/, mid: [0.52, 0.6], fin0: 0.85,
    zones: { engine: [], plan: [{ key: "_wing_", ax0: 0.9 }, { key: "_x6_", ax0: 0.95, s1: 5.7, z0: -1.1 }] }, wing: { s0: 3.1, s1: 5.3, tip: 8.02 } },
  "fsltl-da62": { kind: "da62", keys: /body_albd|wing_albd/, mid: [0.42, 0.52], fin0: 0.8, crown: 0.62, // the tail boom, not the canopy
    eng: { ax0: 1.1, ax1: 2.3, s0: 1.3, s1: 4.8, z0: -0.42, z1: 0.5 },
    zones: { engine: [{ key: "_wing_", ax0: 1.1, ax1: 2.3, s1: 4.8, z1: 0.6 }, { key: "_lod6_", ax0: 1.1, ax1: 2.3, s1: 4.8, z1: 0.6 }],
      plan: [{ key: "_wing_", ax0: 0.7 }, { key: "_lod6_", ax0: 0.72, s1: 4.8 }] }, wing: { s0: 2.8, s1: 4.2, tip: 7.2 } },
  "fsltl-b738": { kind: "b738", air: true, word: { s: 6.6, z: 1.86, size: 1, flap: 0.95 }, dorsal: 5.6, keys: /faib/, mid: [0.55, 0.62], fin0: 1.5, relFin: true,
    eng: { ax0: 3.7, ax1: 6.1, s0: 13.3, s1: 17.6, z1: 0.25 },
    zones: { engine: [{ ax0: 3.7, ax1: 6.1, s0: 13.3, s1: 17.6, z1: 0.25 }], plan: [{ ax0: 2.05, s0: 11, s1: 27 }] } },
  "fsltl-at76": { kind: "at76", air: true, word: { s: 5.2, z: 1.9, size: 1.05, flap: 0.8 }, dorsal: 7.4, keys: /osp_atr_72/, mid: [0.62, 0.68], fin0: 1.2, relFin: true, skip: /PROP/,
    eng: { ax0: 3.2, ax1: 4.9, s0: 8.9, s1: 14.6, z0: 0.5, z1: 2.1 },
    zones: { engine: [{ ax0: 3.2, ax1: 4.9, s0: 8.3, s1: 11.3, z0: 0.4 }, { ax0: 3.2, ax1: 4.9, s0: 11.3, s1: 14.6, z0: 0.4, z1: 1.35 }],
      plan: [{ ax0: 1.25, s0: 9.5, s1: 14.8, z0: 0.95 }] } },
};
const PPM = 100, r3 = (x) => Math.round(x * 1000) / 1000;

for (const type of process.argv.slice(2)) {
  const c = CFG[type], F = c.air ? AIR : SMALL;
  const T = load(type).filter((t) => c.keys.test(t.key) && !/frost|slow|blur/i.test(t.n + t.mat) && !c.skip?.test(t.n));
  const nose = Math.min(...T.map((t) => Math.min(...t.v.map((v) => v[1]))));
  const im = view(T, nose, F.body, PPM, "side", () => [255, 0, 255]);
  png(`work/ref/${type}.png`, im.w, im.h, im.px);
  const solid = (x, y) => x >= 0 && y >= 0 && x < im.w && y < im.h && im.px[(y * im.w + x) * 4 + 3] > 0;
  let L = 0, finTop = -9;
  for (const t of T) for (const v of t.v) { L = Math.max(L, v[1] - nose); if (Math.abs(v[0]) < 0.3 && v[1] - nose > 0.7 * 12 && v[2] > finTop) finTop = v[2]; }
  const px = (s) => Math.round((s - F.body.S0) * PPM), row = (z) => Math.round((F.body.Z0 + F.body.H - z) * PPM);
  const tops = [], lows = [];
  for (let x = px(c.mid[0] * L); x < px(c.mid[1] * L); x++) {
    const ys = [...Array(im.h).keys()].filter((y) => solid(x, y));
    tops.push(F.body.Z0 + F.body.H - ys[0] / PPM); lows.push(F.body.Z0 + F.body.H - ys.at(-1) / PPM);
  }
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1], crown = c.crown ?? med(tops), belly = med(lows);
  const fin0 = c.relFin ? crown + c.fin0 : c.fin0, finProfile = [];
  for (let z = fin0; z < finTop - 0.05; z += c.air ? 0.4 : 0.08) {
    const xs = [...Array(im.w).keys()].filter((x) => solid(x, row(z)) && x / PPM + F.body.S0 > 0.68 * L);
    if (xs.length) finProfile.push([r3(z), r3(xs[0] / PPM + F.body.S0), r3(xs.at(-1) / PPM + F.body.S0)]);
  }
  let engine = null;
  if (c.eng) for (const t of T) for (const [x, y, z] of t.v) {
    const s = y - nose, a = Math.abs(x), e = c.eng;
    if (a < e.ax0 || a > e.ax1 || s < e.s0 || s > e.s1 || z < (e.z0 ?? -9) || z > (e.z1 ?? 9)) continue;
    engine ??= { s0: s, s1: s, z0: z, z1: z };
    engine = { s0: Math.min(engine.s0, s), s1: Math.max(engine.s1, s), z0: Math.min(engine.z0, z), z1: Math.max(engine.z1, z) };
  }
  if (engine) for (const k in engine) engine[k] = r3(engine[k]);
  const geom = { kind: c.kind, L: r3(L), crown: r3(crown), belly: r3(belly), finLE: Math.min(...finProfile.map((p) => p[1])), finTE: Math.max(...finProfile.map((p) => p[2])),
    finTop: r3(finTop), fin0: r3(fin0), finProfile, engine, tank: null, wing: c.wing ?? null, sharklet: null, jet: !c.air, atlas: true,
    ...(c.air ? { scale: r3(Math.min(1, (crown - belly) / A320)), word: c.word, dorsal: c.dorsal } : {}), zones: c.zones };
  writeFileSync(`work/ref/${type}.json`, JSON.stringify({ ...F.body, nose_y: nose, ppm: PPM, geom, frames: { body: F.body, engine: F.body, plan: F.plan } }, null, 1));
  console.log(type, JSON.stringify({ L: geom.L, crown: geom.crown, belly: geom.belly, finLE: geom.finLE, finTE: geom.finTE, finTop: geom.finTop, scale: geom.scale, engine }), JSON.stringify(finProfile.filter((_, i) => i % 4 === 0)));
}
