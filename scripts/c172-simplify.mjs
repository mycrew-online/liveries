// Fewer vertices for the far paint layers. The sim adds the paint's vertices to
// the body's and hides what is too heavy for its size on screen: with 138k
// vertices far away the whole fuselage vanished.
//
// Edges collapse onto one of their own ends, cheapest first (quadric error over
// position and artwork position together), so no vertex ever moves and the
// lettering and stripes stay where they were. Outlines only collapse along
// themselves, and a collapse that would flip a triangle, in space or on the
// artwork, is refused. Merging vertices on a grid instead tore the stripes.
const hf = (b) => { const s = b >> 15 ? -1 : 1, e = (b >> 10) & 31, f = b & 1023; return e ? s * 2 ** (e - 15) * (1 + f / 1024) : s * f * 2 ** -24; };
const D = 5, M = 21;

// prims: from read() with m.vert filled. budgets: vertex counts for the whole
// model; drop: { budget: m2 } leaves out loose bits with less skin than that from
// there on. Returns a Map budget -> one index list per primitive.
export function simplify({ buf, prims }, budgets, drop = {}) {
  const X = [], group = [], members = [], tris = [], own = [], norm = new Map();
  let n = 0;
  prims.forEach((m, pi) => {
    const seen = new Map(), of = new Map(), key = (pi + 1) * 2 ** 24;
    const uv = (k) => [0, 2].map((d) => hf(buf.readUInt16LE(m.attrs.TEXCOORD_0.off + k * m.stride + d)));
    // Metres per unit of artwork: the median over the triangles.
    const scale = [];
    for (let t = 0; t < m.idx.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((d) => m.vert.get(m.idx[t + d]).P), [p, q, r] = [0, 1, 2].map((d) => uv(m.idx[t + d]));
      const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]);
      const A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), B = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
      if (A > 1e-9 && B > 1e-12) scale.push(Math.sqrt(A / B));
    }
    scale.sort((a, b) => a - b);
    const S = scale.length ? scale[scale.length >> 1] : 1;
    for (const [k, v] of m.vert) {
      const t = uv(k), id = v.s + "|" + t.map((c) => Math.round(c * S * 1000)).join();
      let g = seen.get(id);
      if (g == null) { seen.set(id, (g = n++)); X.push(...v.P, t[0] * S, t[1] * S); members.push([]); }
      of.set(k, g); members[g].push(key + k); norm.set(key + k, v.N);
    }
    for (let t = 0; t < m.idx.length; t += 3) {
      const c = [0, 1, 2].map((d) => m.idx[t + d]), g = c.map((k) => of.get(k));
      if (g[0] === g[1] || g[1] === g[2] || g[0] === g[2]) continue;
      tris.push(...g); own.push(...c.map((k) => key + k));
    }
  });
  const T = Int32Array.from(tris), C = Float64Array.from(own), P = Float64Array.from(X), F = T.length / 3;
  const live = new Uint8Array(F).fill(1), ring = Array.from({ length: n }, () => new Set()), Q = new Float64Array(n * M);
  const refs = new Map(); let used = 0;
  const hold = (c) => { const r = refs.get(c) || 0; if (!r) used++; refs.set(c, r + 1); };
  const unhold = (c) => { const r = refs.get(c) - 1; if (!r) used--; refs.set(c, r); };
  for (let f = 0; f < F; f++) for (let d = 0; d < 3; d++) { ring[T[f * 3 + d]].add(f); hold(C[f * 3 + d]); }

  // Distance to the plane spanned by e1, e2 through p, in position + artwork.
  const add = (g, p, e1, e2, w) => {
    let pp = 0, a = 0, b = 0;
    for (let i = 0; i < D; i++) { pp += p[i] * p[i]; a += p[i] * e1[i]; b += p[i] * e2[i]; }
    let o = g * M;
    for (let i = 0; i < D; i++) for (let j = i; j < D; j++) Q[o++] += w * ((i === j ? 1 : 0) - e1[i] * e1[j] - e2[i] * e2[j]);
    for (let i = 0; i < D; i++) Q[o++] += w * (a * e1[i] + b * e2[i] - p[i]);
    Q[o] += w * (pp - a * a - b * b);
  };
  const cost = (u, v) => {
    let s = 0;
    for (const g of [u, v]) {
      let o = g * M;
      for (let i = 0; i < D; i++) for (let j = i; j < D; j++) s += Q[o++] * P[v * D + i] * P[v * D + j] * (i === j ? 1 : 2);
      for (let i = 0; i < D; i++) s += 2 * Q[o++] * P[v * D + i];
      s += Q[o];
    }
    return Math.max(0, s);
  };
  const at = (g) => Array.from(P.subarray(g * D, g * D + D));
  const shared = (u, v) => { let c = 0; for (const f of ring[u]) if (ring[v].has(f)) c++; return c; };
  for (let f = 0; f < F; f++) {
    const [a, b, c] = [0, 1, 2].map((d) => at(T[f * 3 + d])), e1 = b.map((x, i) => x - a[i]), e2 = c.map((x, i) => x - a[i]);
    const l1 = Math.hypot(...e1) || 1; e1.forEach((x, i) => { e1[i] = x / l1; });
    const k = e1.reduce((s, x, i) => s + x * e2[i], 0); e2.forEach((x, i) => { e2[i] = x - k * e1[i]; });
    const l2 = Math.hypot(...e2); if (l2 < 1e-9) continue; e2.forEach((x, i) => { e2[i] = x / l2; });
    for (let d = 0; d < 3; d++) add(T[f * 3 + d], a, e1, e2, (l1 * l2) / 6);
    // An outline also holds its line: distance from the edge itself.
    for (let d = 0; d < 3; d++) {
      const u = T[f * 3 + d], v = T[f * 3 + ((d + 1) % 3)]; if (shared(u, v) === 2) continue;
      const p = at(u), e = at(v).map((x, i) => x - p[i]), l = Math.hypot(...e); if (l < 1e-9) continue;
      const z = new Array(D).fill(0), r = e.map((x) => x / l);
      add(u, p, r, z, l * l * 2); add(v, p, r, z, l * l * 2);
    }
  }
  // The thin corrugated elevator and ailerons share points between both skins and
  // lock up. In the layers with `drop`, seen from far off, those may fold up too.
  let loose = false;
  const pick = (v, c) => { // v's own vertex that faces like c, in the same primitive
    const N = norm.get(c); let best = null, top = loose ? -2 : 0.3;
    for (const k of members[v]) { const M2 = norm.get(k), d = M2[0] * N[0] + M2[1] * N[1] + M2[2] * N[2]; if (d > top) { top = d; best = k; } }
    return best;
  };
  const area = (a, b, c, out) => {
    const A = a * D, B = b * D, K = c * D, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[K] - P[A], vy = P[K + 1] - P[A + 1], vz = P[K + 2] - P[A + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
    out[3] = (P[B + 3] - P[A + 3]) * (P[K + 4] - P[A + 4]) - (P[B + 4] - P[A + 4]) * (P[K + 3] - P[A + 3]);
  };
  const o1 = new Float64Array(4), o2 = new Float64Array(4);
  const near = (u) => { const s = new Map(); for (const f of ring[u]) for (let d = 0; d < 3; d++) { const v = T[f * 3 + d]; if (v !== u) s.set(v, (s.get(v) || 0) + 1); } return s; };
  const allowed = (u, v, nu) => {
    const nv = near(v); let both = 0; for (const k of nu.keys()) if (nv.has(k)) both++;
    if (!loose && both !== nu.get(v)) return false;
    for (const f of ring[u]) {
      const t = [T[f * 3], T[f * 3 + 1], T[f * 3 + 2]]; if (t.includes(v)) continue;
      area(t[0], t[1], t[2], o1); const w = t.map((x) => (x === u ? v : x)); area(w[0], w[1], w[2], o2);
      const l1 = Math.hypot(o1[0], o1[1], o1[2]), l2 = Math.hypot(o2[0], o2[1], o2[2]);
      if (l2 < 1e-10 || (l1 > 1e-10 && o1[0] * o2[0] + o1[1] * o2[1] + o1[2] * o2[2] < 0.2 * l1 * l2)) return false;
      if (Math.abs(o1[3]) > 0.05 * l1 && o1[3] * o2[3] <= 0) return false;
      if (pick(v, C[f * 3 + t.indexOf(u)]) == null) return false;
    }
    return true;
  };
  // Binary heap of [cost, u, v, stamp]; an entry is stale once u's stamp moved.
  const heap = [], stamp = new Int32Array(n), gone = new Uint8Array(n);
  const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
  const offer = (u) => {
    stamp[u]++; if (gone[u] || !ring[u].size) return;
    const nu = near(u), edge = [...nu.values()].some((c) => c !== 2), list = [];
    for (const [v, c] of nu) if (!edge || c !== 2 || (loose && nu.size && ![...nu.values()].includes(1))) list.push([cost(u, v), v]);
    list.sort((a, b) => a[0] - b[0]);
    for (const [c, v] of list) if (allowed(u, v, nu)) { push([c, u, v, stamp[u]]); return; }
  };
  for (let g = 0; g < n; g++) offer(g);

  // Loose bits and their skin, before anything collapses.
  const up = Int32Array.from({ length: n }, (_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, skin = new Float64Array(n), bit = new Int32Array(F);
  for (let f = 0; f < F; f++) { up[top(T[f * 3])] = top(T[f * 3 + 1]); up[top(T[f * 3 + 1])] = top(T[f * 3 + 2]); }
  for (let f = 0; f < F; f++) { bit[f] = top(T[f * 3]); area(T[f * 3], T[f * 3 + 1], T[f * 3 + 2], o1); skin[bit[f]] += Math.hypot(o1[0], o1[1], o1[2]) / 2; }

  const result = new Map(); let last = prims.map((m) => m.idx);
  for (const budget of [...budgets].sort((a, b) => b - a)) {
    if (drop[budget]) loose = true;
    if (drop[budget]) for (let f = 0; f < F; f++) if (live[f] && skin[bit[f]] < drop[budget]) { live[f] = 0; for (let d = 0; d < 3; d++) { ring[T[f * 3 + d]].delete(f); unhold(C[f * 3 + d]); } }
    if (drop[budget]) { heap.length = 0; for (let g = 0; g < n; g++) offer(g); }
    while (used > budget && heap.length) {
      const [, u, v, s] = pop(); if (gone[u] || stamp[u] !== s || !ring[u].size) continue;
      for (const f of [...ring[u]]) {
        const i = [0, 1, 2].findIndex((d) => T[f * 3 + d] === u), dead = [0, 1, 2].some((d) => T[f * 3 + d] === v);
        ring[u].delete(f);
        if (dead) { live[f] = 0; for (let d = 0; d < 3; d++) { ring[T[f * 3 + d]].delete(f); unhold(C[f * 3 + d]); } continue; }
        const c = pick(v, C[f * 3 + i]); hold(c); unhold(C[f * 3 + i]); C[f * 3 + i] = c; T[f * 3 + i] = v; ring[v].add(f);
      }
      for (let i = 0; i < M; i++) Q[v * M + i] += Q[u * M + i];
      gone[u] = 1; const around = [...near(v).keys()]; offer(v); around.forEach(offer);
    }
    const lists = prims.map(() => []);
    for (let f = 0; f < F; f++) if (live[f]) for (let d = 0; d < 3; d++) { const c = C[f * 3 + d], p = Math.floor(c / 2 ** 24); lists[p - 1].push(c - p * 2 ** 24); }
    // A sliver of a few triangles can shrink away: it stays as it last was.
    last = lists.map((l, i) => (l.length ? l : last[i]));
    result.set(budget, last);
    result.reached = { ...result.reached, [budget]: used };
  }
  return result;
}
