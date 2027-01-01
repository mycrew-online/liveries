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

// lift: metres off the skin on top of the export's 2 mm. swing: extra lift per
// metre behind the hinge, so a slightly deflected surface stays under its
// paint (tangent of the angle); the rudder has its own, see RUDDER. cell: vertices closer than this merge (0 keeps the full mesh).
// thin: loose lumps (antennas, wicks) with less skin than this, m2, stay at
// their real size: lifted all round they would swell. Specks are dropped.
const SPECK = 0.002;
export const LODS = {
  0: { lift: 0.004, swing: 0.015, cell: 0 },
  1: { lift: 0.015, swing: 0.03, cell: 0 },
  2: { lift: 0.035, swing: 0.05, cell: 0.012, thin: 0.03 },
  3: { lift: 0.07, swing: 0.08, cell: 0.025, thin: 0.03 },
};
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

// Keeps the nodes `keep` accepts and drops the other nodes and their meshes.
function prune(g, keep) {
  const nodes = [], at = new Map();
  g.nodes.forEach((n, i) => { if (keep(n.name)) { at.set(i, nodes.length); nodes.push(n); } });
  const meshes = nodes.map((n) => g.meshes[n.mesh]);
  nodes.forEach((n, i) => { n.mesh = i; });
  g.scenes = g.scenes.map((c) => ({ ...c, nodes: c.nodes.filter((i) => at.has(i)).map((i) => at.get(i)) })).filter((c) => c.nodes.length);
  g.nodes = nodes; g.meshes = meshes;
}

// Writes <out>.gltf and <out>.bin from the full-detail far export.
// keep: which nodes to write. attach: entries of MOVING, parts that hang off
// their stock node and move with it.
export function writeLod(gltf, out, { lift, swing, cell, thin = 0, keep = () => true, attach = [] }) {
  const { g, buf, prims: every } = read(gltf), prims = every.filter((m) => keep(m.node));
  prune(g, keep);
  const held = (name) => attach.find((h) => h.re.test(name));
  if (attach.length) {
    const free = g.nodes.map((n, i) => i).filter((i) => !held(g.nodes[i].name));
    const own = g.scenes.filter((c) => c.extensions), owned = new Set(own.flatMap((c) => c.nodes));
    const root = free.filter((i) => !owned.has(i));
    g.scenes = [...(root.length ? [{ nodes: root }] : []), ...own.filter((c) => !c.nodes.some((i) => held(g.nodes[i].name))),
      ...g.nodes.flatMap((n, i) => (held(n.name) ? [{ nodes: [i], extensions: { ASOBO_unique_id: { id: held(n.name).id } } }] : []))];
  }
  const box = [[9e9, 9e9, 9e9], [-9e9, -9e9, -9e9]];
  const vtx = [], i16 = [], i32 = [], accessors = [];
  let vBytes = 0, b16 = 0, b32 = 0, tris = 0;
  // Lift direction: the mean normal of all vertices at one spot that face
  // roughly the same way, so panels stay closed at soft edges while the two
  // sides of a thin tail or wing edge still move apart.
  const spots = new Map(), spot = (P) => P.map((c) => Math.round(c * 5000)).join();
  for (const m of prims) {
    const pn = m.attrs.POSITION.off, nn = m.attrs.NORMAL.off;
    m.used = [...new Set(m.idx)];
    m.vert = new Map(m.used.map((k) => {
      const o = k * m.stride, P = [0, 4, 8].map((d) => buf.readFloatLE(pn + o + d)), N = i8(buf, nn + o), l = Math.hypot(...N) || 1;
      const v = { P, N: N.map((c) => c / l) }, s = spot(P);
      (spots.get(s) ?? spots.set(s, []).get(s)).push(v.N);
      return [k, v];
    }));
  }
  for (const m of prims) {
    // Paint that moves with its part needs no room for the movement.
    const on = held(m.node), hinge = on ? null : HINGE.find(([re]) => re.test(m.node));
    const rep = new Map(), cells = new Map(), root = new Map(m.used.map((k) => [k, k]));
    const find = (k) => { while (root.get(k) !== k) { root.set(k, root.get(root.get(k))); k = root.get(k); } return k; };
    if (cell) for (let t = 0; t < m.idx.length; t += 3) { root.set(find(m.idx[t]), find(m.idx[t + 1])); root.set(find(m.idx[t + 1]), find(m.idx[t + 2])); }
    // Texture island borders stay where they are, or merging opens cracks there.
    const rim = new Set();
    if (cell) {
      const edges = new Map();
      for (let t = 0; t < m.idx.length; t += 3) for (let d = 0; d < 3; d++) { const a = m.idx[t + d], b = m.idx[t + (d + 1) % 3], e = a < b ? a * 1e6 + b : b * 1e6 + a; edges.set(e, (edges.get(e) || 0) + 1); }
      for (const [e, n] of edges) if (n === 1) { rim.add(Math.floor(e / 1e6)); rim.add(e % 1e6); }
    }
    // Loose bits, joined by position across islands, and their skin area.
    const bit = new Map(), area = new Map(), net = new Map();
    if (thin) {
      const up = new Map(), top = (s) => { while (up.get(s) !== s) { up.set(s, up.get(up.get(s))); s = up.get(s); } return s; };
      const sp = new Map(m.used.map((k) => [k, spot(m.vert.get(k).P)]));
      for (const s of sp.values()) up.set(s, s);
      for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((d) => sp.get(m.idx[t + d])); up.set(top(a), top(b)); up.set(top(b), top(c)); }
      for (const k of m.used) bit.set(k, top(sp.get(k)));
      for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((d) => m.vert.get(m.idx[t + d]).P), u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]); const s = bit.get(m.idx[t]), F = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; area.set(s, (area.get(s) || 0) + Math.hypot(...F) / 2); const w = net.get(s) ?? net.set(s, [0, 0, 0]).get(s); F.forEach((c, i) => { w[i] += c / 2; }); }
    }
    // A closed lump's faces cancel out, a flush panel's add up. The rudder tip
    // is a small closed cap too, but part of the outline: it lifts.
    const lumps = new Set([...area].filter(([s, a]) => a < (/RUDDER|TAIL/.test(m.node) ? 0.02 : thin) && Math.hypot(...net.get(s)) < 0.7 * a).map(([s]) => s));
    const specks = new Set([...area].filter(([, a]) => a < SPECK).map(([s]) => s));
    const keepAll = specks.size === area.size;
    // Parts smaller than a few cells (hinges) keep their full shape.
    const span = Math.max(...[0, 1, 2].map((i) => { const q = m.used.map((k) => m.vert.get(k).P[i]); return q.reduce((a, b) => Math.max(a, b)) - q.reduce((a, b) => Math.min(a, b)); }));
    const whole = !cell || span < cell * 8;
    for (const k of m.used) {
      if (whole || rim.has(k)) { rep.set(k, k); continue; }
      // One vertex stands for a cell: same texture island, same facing.
      const { P, N } = m.vert.get(k), ax = N.map(Math.abs), d = ax.indexOf(Math.max(...ax));
      const c = `${find(k)},${d}${N[d] > 0},${P.map((q) => Math.floor(q / cell)).join()}`;
      if (!cells.has(c)) cells.set(c, k);
      rep.set(k, cells.get(c));
    }
    const slot = new Map(), idx = [];
    for (let t = 0; t < m.idx.length; t += 3) {
      if (!keepAll && specks.has(bit.get(m.idx[t]))) continue;
      const q = [0, 1, 2].map((d) => rep.get(m.idx[t + d]));
      if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) continue;
      if (!whole) {
        // Merging can turn a sliver over: drop it, its neighbours cover the spot.
        const face = (ks) => { const [a, b, c] = ks.map((k) => m.vert.get(k).P), u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]); return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
        const f0 = face([0, 1, 2].map((d) => m.idx[t + d])), f1 = face(q);
        if (f0[0] * f1[0] + f0[1] * f1[1] + f0[2] * f1[2] < 0) continue;
      }
      for (const k of q) { if (!slot.has(k)) slot.set(k, slot.size); idx.push(slot.get(k)); }
    }
    if (!idx.length) throw new Error("nothing left of " + m.node);
    const block = Buffer.alloc(slot.size * m.stride), lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9], po = m.attrs.POSITION.off - m.first;
    for (const [k, n] of slot) {
      buf.copy(block, n * m.stride, m.first + k * m.stride, m.first + (k + 1) * m.stride);
      const { P, N } = m.vert.get(k), S = [0, 0, 0];
      for (const M of spots.get(spot(P))) if (M[0] * N[0] + M[1] * N[1] + M[2] * N[2] > 0.2) for (let i = 0; i < 3; i++) S[i] += M[i];
      const l = Math.hypot(...S) || 1, D = S.map((c) => c / l), miter = Math.min(1.6, 1 / Math.max(0.4, D[0] * N[0] + D[1] * N[1] + D[2] * N[2]));
      const slim = thin && lumps.has(bit.get(k)), Q = P.map((c, i) => c + D[i] * (slim ? 0.004 : lift) * miter);
      if (hinge && !slim) Q[hinge[2]] += Math.sign(Math.abs(N[hinge[2]]) > 0.2 ? N[hinge[2]] : 0) * Math.abs(hinge[1](P) - P[2]) * (hinge[2] === 0 ? Math.max(swing, Math.tan((RUDDER * Math.PI) / 180)) : swing);
      if (on) {
        turn(on.rot, Q).forEach((c, i) => { Q[i] = c + on.move[i]; });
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
