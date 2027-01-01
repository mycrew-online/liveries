// Distance models for the C172 decal liveries, made from the compiled far
// export (all decals in model space). Plain CPU, no Blender or fspackagetool.
//
// The sim swaps in simpler bodies with distance. They stick out of paint that
// hugs the detailed skin, so the livery breaks up, and unevenly: on the last
// body most of the rudder shows on one side only (measured on FSLTL's C172
// LOD03 and LOD06). Each distance model therefore stands further off the skin,
// always about a pixel at the distance it is used, and has fewer triangles.
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { simplify } from "./c172-simplify.mjs";

// lift: metres off the skin on top of the export's 2 mm. swing: extra lift per
// metre behind the hinge (tangent of the angle) for paint that does not move
// with its part. thin: loose lumps (antennas, wicks) with less skin than this,
// m2, stay at their real size: lifted all round they would swell. Specks go.
const SPECK = 0.002;
// Measured on FSLTL's C172: the LOD03 body needs 10-15 mm, the last one 70 mm.
// More lift than needed breaks up lettering. The stock C172 has bodies up to at
// least LOD06, and a body without a matching LIVERY_LOD shows bare: beyond 52 m
// the whole plane was white with LOD00..03 only.
// part: lift for the rudder, elevator and ailerons, whose models get simpler
// sooner. More than needed covers the lettering next to the rudder.
// max: vertices in the whole layer. The sim's table (High): 150k from 60 % of the
// screen height, 60k from 24 %, 30k from 12 %, 5k from 2 %, body included.
export const LODS = {
  0: { lift: 0.004, swing: 0.015 },
  1: { lift: 0.01, part: 0.015, swing: 0.03 },
  2: { lift: 0.012, part: 0.015, swing: 0.05, max: 110000 },
  3: { lift: 0.015, part: 0.02, swing: 0.08, max: 60000 },
  4: { lift: 0.025, swing: 0.08, max: 30000 },
  5: { lift: 0.045, swing: 0.08, thin: 0.03, max: 14000, drop: 0.002 },
  6: { lift: 0.07, swing: 0.08, thin: 0.03, max: 9000, drop: 0.005 },
};
LODS[7] = { ...LODS[6], max: 5000, drop: 0.01 };
// The rudder is rarely straight in flight (seen live: one whole side bare in
// cruise), so its paint clears this many degrees at every distance.
export const RUDDER = Number(process.env.C172_RUDDER || 6);
// Hinge lines measured on the kit, model space (x port, y up, z forward), and
// the axis the paint moves along.
const HINGE = [[/RUDDER/, ([, y]) => -4.83 - 0.6 * Math.max(0, y - 0.1), 0], [/ELEVATOR/, () => -4.78, 1], [/AILERON/, ([x]) => -1.17 + 0.122 * Math.abs(x), 1]];
// The stock nodes the moving parts hang on, and how model space maps into each
// (node = rot * model + move). Fitted on the paint kit's own parts, to 1 mm.
export const MOVING = [
  { re: /RUDDER/, id: "x0_RUDDER", part: "tail", rot: [[0.999999,-0.000722,-0.000848],[0.000722,1,-0.000536],[0.000848,0.000535,0.999999]], move: [-0.004,-0.5724,5.0712] },
  { re: /ELEVATOR_MyCrew/, id: "x0_ELEVATOR", part: "tail", rot: [[1,-0.000015,-0.00001],[0.000016,0.991782,0.127936],[0.000008,-0.127936,0.991782]], move: [0,0.6657,4.7756] },
  { re: /ELEVATOR_TRIM/, id: "x0_ELEVATOR_TRIM", part: "tail", rot: [[1,-0.000695,0.000082],[0.000677,0.990585,0.136897],[-0.000176,-0.136897,0.990585]], move: [0.765,0.6973,5.0674] },
  { re: /AILERON_LEFT/, id: "x0_AILERON_LEFT", part: "wing_left", rot: [[0.999932,-0.010434,0.005157],[0.010823,0.996551,-0.082275],[-0.004281,0.082325,0.996596]], move: [-3.8827,-0.7771,0.8468] },
  { re: /AILERON_RIGHT/, id: "x0_AILERON_RIGHT", part: "wing_right", rot: [[0.999931,-0.010863,0.004406],[0.010462,0.996528,0.082601],[-0.005288,-0.082549,0.996573]], move: [3.9053,-0.5627,0.9256] },
];
const turn = (R, v) => R.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

export function read(gltf) {
  const g = JSON.parse(readFileSync(gltf, "utf8")), buf = readFileSync(join(dirname(gltf), g.buffers[0].uri));
  const prims = [];
  for (const node of g.nodes) for (const p of g.meshes[node.mesh].primitives) {
    const x = p.extras?.ASOBO_primitive ?? {}, at = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView]; return { a, v, off: (v.byteOffset || 0) + (a.byteOffset || 0) }; };
    const ix = at(p.indices), size = BYTES[ix.a.componentType], n = x.PrimitiveCount ? x.PrimitiveCount * 3 : ix.a.count;
    const base = x.BaseVertexIndex || 0, start = x.StartIndex || 0;
    const idx = Array.from({ length: n }, (_, k) => (size === 4 ? buf.readUInt32LE(ix.off + (start + k) * 4) : buf.readUInt16LE(ix.off + (start + k) * 2)) + base);
    const attrs = Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, at(i)]));
    const first = Math.min(...Object.values(attrs).map((q) => q.off)), stride = attrs.POSITION.v.byteStride;
    prims.push({ node: node.name, p, idx, attrs, first, stride });
  }
  return { g, buf, prims };
}

const i8 = (b, o) => [b.readInt8(o) / 127, b.readInt8(o + 1) / 127, b.readInt8(o + 2) / 127];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const unit = (v, or = v) => { const l = Math.hypot(...v); return l ? v.map((c) => c / l) : or; };
const main = (N) => { const a = N.map(Math.abs), d = a.indexOf(Math.max(...a)); return d * 2 + (N[d] > 0 ? 1 : 0); };

// Decals are not sorted by depth: where lifted paint lies over other paint the
// lower layer can be drawn on top (title broken at 45 m, stripe flickering at
// the rudder foot). Lifted along the bare normals, the sides of every dent and
// fold cross each other, so the paint is lifted along the body's smoothed
// shape, averaged over a neighbourhood wider than the lift, and no further than
// the stock bodies need.
const shapes = new Map();
// Every shape holds a whole model: let go of them once a part is written.
export const forget = () => { shapes.clear(); light.clear(); };
export const forgetShapes = () => shapes.clear();
// The lighter meshes do not depend on the lift: one run per model gives them all.
const light = new Map(), DROP = Object.fromEntries(Object.values(LODS).filter((o) => o.drop).map((o) => [o.max, o.drop])), BUDGETS = [...new Set(Object.values(LODS).map((o) => o.max).filter(Boolean))];
function shape(gltf, { lift, swing, thin = 0, part = lift }, moving) {
  const id = [gltf, lift, swing, thin, part, moving].join();
  if (shapes.has(id)) return shapes.get(id);
  const src = read(gltf), { buf, prims } = src, spots = new Map(), spot = (P) => P.map((c) => Math.round(c * 5000)).join();
  for (const m of prims) {
    m.used = [...new Set(m.idx)];
    m.vert = new Map(m.used.map((k) => {
      const o = k * m.stride, P = [0, 4, 8].map((d) => buf.readFloatLE(m.attrs.POSITION.off + o + d)), N = unit(i8(buf, m.attrs.NORMAL.off + o)), s = spot(P);
      (spots.get(s) ?? spots.set(s, []).get(s)).push(N);
      return [k, { P, N, s }];
    }));
  }
  // The skin's normals, weighted by area, in cells by facing.
  const R = Math.max(0.03, lift * 3), C = R / 2, field = new Map(), at = (x, y, z, d) => (((x + 512) * 1024 + y + 512) * 1024 + z + 512) * 6 + d;
  for (const m of prims) for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((d) => m.vert.get(m.idx[t + d])), u = sub(b.P, a.P), v = sub(c.P, a.P), F = cross(u, v), A = Math.hypot(...F);
    if (!A) continue;
    const N = F.map((x) => (dot(F, a.N) < 0 ? -x : x) / A), d = main(N), k = Math.min(12, Math.max(1, Math.ceil(Math.sqrt(A) / C))), W = A / (k * (k + 1));
    for (let p = 0; p < k; p++) for (let q = 0; q < k - p; q++) {
      const P = a.P.map((x, i) => x + ((p + 1 / 3) / k) * u[i] + ((q + 1 / 3) / k) * v[i]), key = at(...P.map((x) => Math.floor(x / C)), d);
      let e = field.get(key); if (!e) field.set(key, (e = new Float64Array(7)));
      for (let i = 0; i < 3; i++) { e[i] += N[i] * W; e[3 + i] += P[i] * W; }
      e[6] += W;
    }
  }
  const smooth = (P, N) => {
    const [x, y, z] = P.map((c) => Math.floor(c / C)), S = [0, 0, 0];
    for (let d = 0; d < 6; d++) {
      if ((d & 1 ? 1 : -1) * N[d >> 1] < -0.6) continue;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
        const e = field.get(at(x + i, y + j, z + k, d)); if (!e) continue;
        const w = 1 - Math.hypot(e[3] / e[6] - P[0], e[4] / e[6] - P[1], e[5] / e[6] - P[2]) / R; if (w <= 0) continue;
        const g = (e[0] * N[0] + e[1] * N[1] + e[2] * N[2]) / (Math.hypot(e[0], e[1], e[2]) || 1); if (g <= 0) continue;
        S[0] += e[0] * w * g; S[1] += e[1] * w * g; S[2] += e[2] * w * g;
      }
    }
    return unit(S, N);
  };
  const dirs = new Map();
  for (const m of prims) {
    // Paint that moves with its part needs no room for the movement.
    const hinge = moving && MOVING.some((h) => h.re.test(m.node)) ? null : HINGE.find(([re]) => re.test(m.node));
    // Loose bits, joined by position, and their skin area.
    const bit = new Map(), area = new Map(), net = new Map();
    if (thin) {
      const up = new Map(), top = (s) => { while (up.get(s) !== s) { up.set(s, up.get(up.get(s))); s = up.get(s); } return s; };
      for (const v of m.vert.values()) up.set(v.s, v.s);
      for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((d) => m.vert.get(m.idx[t + d]).s); up.set(top(a), top(b)); up.set(top(b), top(c)); }
      for (const [k, v] of m.vert) bit.set(k, top(v.s));
      for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((d) => m.vert.get(m.idx[t + d]).P), s = bit.get(m.idx[t]), F = cross(sub(b, a), sub(c, a)); area.set(s, (area.get(s) || 0) + Math.hypot(...F) / 2); const w = net.get(s) ?? net.set(s, [0, 0, 0]).get(s); F.forEach((x, i) => { w[i] += x / 2; }); }
    }
    // A closed lump's faces cancel out, a flush panel's add up. The rudder tip
    // is a small closed cap too, but part of the outline: it lifts.
    const lumps = new Set([...area].filter(([s, a]) => a < (/RUDDER|TAIL/.test(m.node) ? 0.02 : thin) && Math.hypot(...net.get(s)) < 0.7 * a).map(([s]) => s));
    const specks = new Set([...area].filter(([, a]) => a < SPECK).map(([s]) => s)), keepAll = specks.size === area.size;
    for (const [k, v] of m.vert) {
      const S = [0, 0, 0]; for (const M of spots.get(v.s)) if (dot(M, v.N) > 0.2) for (let i = 0; i < 3; i++) S[i] += M[i];
      const E = unit(S, v.N), slim = thin && lumps.has(bit.get(k)), dk = v.s + "|" + E.map((c) => Math.round(c * 20)).join();
      v.D = slim ? E : dirs.get(dk) ?? dirs.set(dk, smooth(v.P, E)).get(dk);
      const far = (slim ? 0.004 : hinge ? part : lift) * Math.min(1.4, 1 / Math.max(0.5, dot(v.D, E)));
      v.Q = v.P.map((c, i) => c + v.D[i] * far);
      if (hinge && !slim) { const s = v.N[hinge[2]]; if (Math.abs(s) > 0.2) v.Q[hinge[2]] += Math.sign(s) * Math.abs(hinge[1](v.P) - v.P[2]) * (hinge[2] === 0 ? Math.max(swing, Math.tan((RUDDER * Math.PI) / 180)) : swing); }
    }
    m.keep = new Uint8Array(m.idx.length / 3).fill(1);
    for (let t = 0; t < m.keep.length; t++) {
      if (!keepAll && specks.has(bit.get(m.idx[t * 3]))) m.keep[t] = 0;
    }
  }
  shapes.set(id, src);
  return src;
}

// Keeps the nodes `keep` accepts and drops the other nodes and their meshes.
function prune(g, keep) {
  const nodes = [], at = new Map();
  g.nodes.forEach((n, i) => { if (keep(n.name)) { at.set(i, nodes.length); nodes.push(n); } });
  const meshes = nodes.map((n) => g.meshes[n.mesh]);
  nodes.forEach((n, i) => { n.mesh = i; });
  g.scenes = g.scenes.map((c) => ({ ...c, nodes: c.nodes.filter((i) => at.has(i)).map((i) => at.get(i)) })).filter((c) => c.nodes.length);
  g.nodes = nodes; g.meshes = meshes;
}

// Writes <out>.gltf and <out>.bin from a compiled export. keep: which nodes to
// write. attach: entries of MOVING, parts that hang off their stock node and
// move with it.
// max: one of LODS' vertex budgets; unset = the full mesh. A part on its own
// takes its budgets from steps: { vertices: smallest loose bit to keep, m2 }.
export function writeLod(gltf, out, { lift, swing, thin, part, max, steps, keep = () => true, attach = [], moving = attach.length > 0 }) {
  const src = shape(gltf, { lift, swing, thin, part }, moving), g = structuredClone(src.g), { buf } = src;
  // Same order as read(): every node's primitives in turn.
  // A part on its own (attach) gets a budget of its own.
  const own = attach.length && max, pool = own ? src.prims.filter((m) => keep(m.node)) : src.prims, run = own ? gltf + pool.map((m) => m.node) + Object.entries(steps ?? { [max]: 0 }) : gltf;
  if (max && !light.has(run)) light.set(run, own ? simplify({ buf, prims: pool }, Object.keys(steps ?? { [max]: 0 }).map(Number), steps) : simplify(src, BUDGETS, DROP));
  const lists = max && light.get(run).get(max);
  let n = 0; const all = g.nodes.flatMap((node) => g.meshes[node.mesh].primitives.map((p) => { const m = { ...src.prims[n], p }; const at = pool.indexOf(src.prims[n++]); if (lists && at >= 0) { m.idx = lists[at]; m.keep = null; } return m; })), prims = all.filter((m) => keep(m.node));
  prune(g, keep);
  const held = (name) => attach.find((h) => h.re.test(name));
  if (attach.length) {
    const free = g.nodes.map((n, i) => i).filter((i) => !held(g.nodes[i].name));
    const kept = g.scenes.filter((c) => c.extensions), owned = new Set(kept.flatMap((c) => c.nodes));
    const root = free.filter((i) => !owned.has(i));
    g.scenes = [...(root.length ? [{ nodes: root }] : []), ...kept.filter((c) => !c.nodes.some((i) => held(g.nodes[i].name))),
      ...g.nodes.flatMap((n, i) => (held(n.name) ? [{ nodes: [i], extensions: { ASOBO_unique_id: { id: held(n.name).id } } }] : []))];
  }
  const box = [[9e9, 9e9, 9e9], [-9e9, -9e9, -9e9]], vtx = [], i16 = [], i32 = [], accessors = [];
  let vBytes = 0, b16 = 0, b32 = 0, tris = 0;
  for (const m of prims) {
    const on = held(m.node), slot = new Map(), idx = [];
    for (let t = 0; t < m.idx.length; t += 3) {
      if (m.keep && !m.keep[t / 3]) continue;
      const v = m.idx.slice(t, t + 3);
      for (const k of v) { if (!slot.has(k)) slot.set(k, slot.size); idx.push(slot.get(k)); }
    }
    if (!idx.length) throw new Error("nothing left of " + m.node);
    const block = Buffer.alloc(slot.size * m.stride), lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9], po = m.attrs.POSITION.off - m.first;
    for (const [k, n] of slot) {
      buf.copy(block, n * m.stride, m.first + k * m.stride, m.first + (k + 1) * m.stride);
      let Q = m.vert.get(k).Q;
      if (on) {
        Q = turn(on.rot, Q).map((c, i) => c + on.move[i]);
        for (const a of ["NORMAL", "TANGENT"]) if (m.attrs[a]) { const o = n * m.stride + m.attrs[a].off - m.first; turn(on.rot, i8(block, o)).forEach((c, i) => block.writeInt8(Math.round(Math.max(-1, Math.min(1, c)) * 127), o + i)); }
      }
      Q.forEach((c, i) => { block.writeFloatLE(c, n * m.stride + po + i * 4); const f = Math.fround(c); lo[i] = Math.min(lo[i], f); hi[i] = Math.max(hi[i], f); });
    }
    for (let i = 0; i < 3; i++) { box[0][i] = Math.min(box[0][i], lo[i]); box[1][i] = Math.max(box[1][i], hi[i]); }
    for (const [k, q] of Object.entries(m.attrs)) {
      const a = { ...q.a, bufferView: 0, byteOffset: vBytes + q.off - m.first, count: slot.size };
      if (k === "POSITION") { a.min = lo; a.max = hi; }
      m.p.attributes[k] = accessors.push(a) - 1;
    }
    const wide = slot.size > 65535, ib = Buffer.alloc(idx.length * (wide ? 4 : 2));
    idx.forEach((v, n) => (wide ? ib.writeUInt32LE(v, n * 4) : ib.writeUInt16LE(v, n * 2)));
    m.p.indices = accessors.push({ ...g.accessors[m.p.indices], bufferView: wide ? 2 : 1, byteOffset: wide ? b32 : b16, componentType: wide ? 5125 : 5123, count: idx.length }) - 1;
    (wide ? i32 : i16).push(ib);
    if (wide) b32 += ib.length; else b16 += ib.length;
    if (m.p.extras?.ASOBO_primitive) {
      const { BaseVertexIndex, StartIndex, ...x } = m.p.extras.ASOBO_primitive;
      m.p.extras.ASOBO_primitive = { ...x, PrimitiveCount: idx.length / 3, VertexCount: slot.size };
    }
    vtx.push(block); vBytes += block.length; tris += idx.length / 3;
  }
  const pad = Buffer.alloc((4 - (b16 % 4)) % 4), view = (name) => { const v = g.bufferViews.find((q) => q.name === name); return v && { ...v }; };
  const V = view("BufferViewVertexND"), A = view("BufferViewIndexU16"), W = view("BufferViewIndexU32") ?? { ...A, name: "BufferViewIndexU32" };
  const views = [{ ...V, byteLength: vBytes }, { ...A, byteOffset: vBytes, byteLength: b16 }];
  if (!b16) throw new Error("no 16-bit indices");
  if (b32) views.push({ ...W, byteOffset: vBytes + b16 + pad.length, byteLength: b32 });
  const bin = Buffer.concat([...vtx, ...i16, pad, ...i32]);
  Object.assign(g.asset.extensions.ASOBO_asset_optimized, { BoundingBoxMin: box[0], BoundingBoxMax: box[1] });
  g.accessors = accessors; g.bufferViews = views; g.buffers = [{ byteLength: bin.length, uri: basename(out) + ".bin" }];
  writeFileSync(out + ".bin", bin);
  writeFileSync(out + ".gltf", JSON.stringify(g, null, 1));
  return { tris, bytes: bin.length };
}
