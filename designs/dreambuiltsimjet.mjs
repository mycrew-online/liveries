// DreamBuiltSim on the FSLTL business aircraft (Learjet 25, Citation CJ4, King
// Air 350, TBM 930, Caravan, DA62): the five designs of designs/dreambuiltsim.mjs in each
// aircraft's own measured geometry (blender/bizref.py, scripts/bizref.mjs), wings included.
//
// body: fuselage and fin, engine: nacelles and tip tanks, plan: the wings from
// below (nose left, port up). The sim draws its own registration on the CJ4,
// King Air, TBM, Caravan and DA62: SPOT keeps titles off those panels.
import { P, svg, box, title, ribbon, finFit } from "./common.mjs";
import { INK, PAPER, YELLOW, HEX, LEAN, logo, flaps } from "./dreambuiltsim.mjs";
import { dial, rnd } from "./dreambuiltsim172.mjs";

export const name = "DreamBuiltSim";
const GHOST = "#34343c";

// Per aircraft: cut, where the ink rear starts (s at the title's height); word,
// the title [s, z, size]; ink, whether the title sits on the ink rear; nose,
// the small logo [s, z, height]; line, the height of the cheatline.
const SPOT = {
  c25c: { cut: 8.45, word: [3.55, 0.68, 0.31], ink: false, nose: [2.55, 0.8, 0.58], line: 0.09 },
  b350: { cut: 9.15, word: [9.55, 0.3, 0.27], ink: true, nose: [1.35, 0.1, 0.46], line: -0.28 },
  tbm9: { cut: 6.35, word: [6.86, 0.8, 0.205], ink: true, nose: [2.1, 0.27, 0.38], line: -0.02 },
  "208b": { cut: 8.35, word: [8.65, -0.3, 0.26], ink: true, nose: [1.15, -0.86, 0.44], line: -0.58 },
  da62: { cut: 4.8, word: [6.66, 0.24, 0.195], ink: true, nose: [1.15, 0.22, 0.34], line: 0.0, fin: { zMin: 0.8, topGap: 0.22 } },
  lj25p: { cut: 7.0, word: null, ink: true, nose: [3.05, -0.1, 0.36], line: -0.42 },
};
const at = (g) => SPOT[g.kind];
const side = (g, body) => svg(body, "", g.frames.body);
const plan = (g, body) => svg(body, "", g.frames.plan);
const all = (fill) => box(-1, -2, 17, 5, fill);

const slant = (g, s, w, fill = INK) => {
  const z0 = -2, z1 = 5, q = (x, z) => [x + z * LEAN, z];
  return `<path d="${P`M ${q(s, z0)} L ${q(s, z1)} L ${q(s + w, z1)} L ${q(s + w, z0)} Z`}" fill="${fill}"/>`;
};
const finSpot = (g) => finFit(g, HEX, { margin: 0.1, max: 1.35, min: 0.3, zMin: g.crown + 0.25, topGap: g.kind === "tbm9" ? 0.2 : 0.42, ...at(g).fin });
const finLogo = (g, line, bg) => logo(...finSpot(g), line, bg);
const noseLogo = (g, line = INK, bg = "none") => logo(...at(g).nose, line, bg);
const word = (g, fill) => {
  const w = at(g).word;
  return w ? title(...w, [["DREAMBUILTSIM", fill, 600]], { family: "Oswald", spacing: 0.06 * w[2] }) : "";
};
const own = (g, on) => word(g, at(g).ink ? on : INK);
// The Learjet's title rides the nacelle and its registration is painted.
const nacelleWord = (g, fill, size = 0.225) => {
  if (at(g).word) return "";
  const e = g.engine;
  return title((e.s0 + e.s1) / 2 + 0.12, (e.z0 + e.z1) / 2 - size * 0.4, size, [["DREAMBUILTSIM", fill, 600]], { family: "Oswald", spacing: 0.04 * size, anchor: "middle" });
};
const REG = { a: "OK-DJA", b: "OK-DJB", c: "OK-DJC", d: "OK-DJD", e: "OK-DJE" };
const reg = (g, v, fill) => g.kind === "lj25p" ? title(11.25, 0.02, 0.24, [[REG[v], fill, 500]], { family: "Oswald", spacing: 0.01, anchor: "middle" }) : "";

const engine = (body, band, text = PAPER) => (g) => {
  const e = g.engine;
  if (!e) return side(g, "");
  const lip = g.kind === "b350" ? "" : box(e.s0 - 0.5, e.z0 - 0.5, e.s0 + 0.14, e.z1 + 0.5, band);
  if (!g.tank) return side(g, all(body) + lip);
  const split = (e.z0 + g.tank.z1) / 2, t = g.tank;
  return side(g, box(-1, split, 17, 5, body) + box(e.s0 - 0.5, split, e.s0 + 0.14, e.z1 + 0.5, band) +
    box(-1, -2, 17, split, body) + box(t.s0 - 0.5, -2, t.s0 + 0.5, split, band) + nacelleWord(g, text));
};

// Wings: draw(sign) gives one side, y = span.
const both = (draw) => draw(1) + draw(-1);
const band = (g, k, y0, y1, fill, rake = 0.577) => {
  const { s0, s1 } = g.wing, a = s0 - 1, b = s1 + 1, q = (x, y) => [x, k * (y + (x - s0) * rake)];
  return `<path d="${P`M ${q(a, y0)} L ${q(b, y0)} L ${q(b, y1)} L ${q(a, y1)} Z`}" fill="${fill}"/>`;
};
const strip = (g, k, y0, y1, fill, s0 = g.wing.s0 - 1, s1 = g.wing.s1 + 1) => box(s0, Math.min(k * y0, k * y1), s1, Math.max(k * y0, k * y1), fill);

export const variants = {
  a: {
    label: "Hex Cut",
    font: "Oswald",
    body: (g) => { const c = at(g).cut - (at(g).word?.[1] ?? 0.4) * LEAN; return side(g, `
${all(PAPER)}${slant(g, c, 12)}${slant(g, c - 0.24, 0.12)}${slant(g, c - 0.4, 0.05)}
${noseLogo(g)}${finLogo(g, PAPER)}${own(g, PAPER)}${reg(g, "a", PAPER)}`); },
    engine: engine(INK, PAPER),
    plan: (g) => { const y = g.wing.tip * 0.56; return plan(g, both((k) => band(g, k, y, 12, INK) + band(g, k, y - 0.32, y - 0.15, INK) + band(g, k, y - 0.48, y - 0.4, INK))); },
  },

  b: {
    label: "Night Rig",
    font: "Oswald",
    body: (g) => { const { line, cut } = at(g), R = g.kind === "tbm9" ? 1.5 : 1.9; return side(g, `
${all(INK)}${dial(cut + 0.6, 0.6, R, { ink: GHOST, num: 0.28, w: 1.4 })}${dial(cut + 0.6, 0.6, R * 0.55, { ink: GHOST, num: 0 })}
${box(-1, line, 17, line + 0.03, PAPER)}
${noseLogo(g, INK, PAPER)}${finLogo(g, INK, PAPER)}${word(g, PAPER)}${reg(g, "b", PAPER)}`); },
    engine: engine(INK, PAPER),
    plan: (g) => { const t = g.wing.tip; return plan(g, box(-1, -9.5, 17, 9.5, INK) + both((k) => band(g, k, t * 0.74, 12, PAPER) + band(g, k, t * 0.7, t * 0.708, PAPER))); },
  },

  c: {
    label: "Split-Flap",
    font: "Oswald",
    body(g) {
      const c = at(g), W = c.word, h = W ? W[2] * 1.02 : 0.27, w = h * 0.66, gap = h * 0.06, CH = "ABCDEFGHIKLMNOPRSTUVWXYZ0123456789";
      const s0 = W ? W[0] : c.cut, z0 = W ? W[1] - h * 0.12 : 0.1, from = c.cut - 1.1, full = c.cut + 1.5;
      let board = "";
      for (let r = -9; r < 14; r++) for (let n = -40; n < 70; n++) {
        const s = s0 + n * (w + gap), z = z0 + r * (h + gap), i = (r + 11) * 131 + n + 41;
        if (g.kind === "b350" && s < 8.8 && z < 0.22) continue; // the sim's registration
        if (g.kind === "208b" && s < 7.8 && z < -0.6) continue;
        if (s < from || s > 17 || (W && r === 0 && n >= -1 && n <= 13)) continue;
        const t = Math.min(1, (s - from) / (full - from));
        if (s < full && rnd(i, 1) > t ** 1.4) continue;
        const quiet = z > g.crown + 0.25; // logo and the sim's registration
        const ch = quiet || rnd(i, 2) < 0.45 ? " " : CH[Math.floor(rnd(i, 3) * CH.length)];
        board += flaps(s, z, ch, w, h, gap).replace("#f3f0e7", "#5c5c64");
      }
      const row = W ? flaps(s0, z0, "DREAMBUILTSIM", w, h, gap) : "";
      const panel = W ? box(s0 - w * 0.4, z0 - gap * 2, s0 + 13 * (w + gap) + w * 0.4 - gap, z0 + h + gap * 2, c.ink ? "#050505" : PAPER) : "";
      // Behind the sim's registration on the TBM: a quiet ink panel.
      const quiet = g.kind === "tbm9" ? box(7.05, 0.38, 8.4, 0.74, "#050505") : g.kind === "da62" ? box(5.2, 0.14, 6.58, 0.64, "#050505") : g.kind === "lj25p" ? box(10.7, -0.06, 11.8, 0.3, "#050505") : "";
      return side(g, `
${all(PAPER)}${box(full, -2, 17, 5, "#050505")}${board}${panel}${row}${quiet}
${noseLogo(g)}${finLogo(g, INK, PAPER)}${reg(g, "c", PAPER)}`);
    },
    engine: engine(INK, PAPER),
    plan(g) {
      const w = 0.3, h = 0.42, gap = 0.03, { s0, s1, tip } = g.wing; let t = "";
      for (let n = 0; s0 - 0.6 + n * (h + gap) < s1 + 0.6; n++) for (let r = 0; r * (w + gap) < tip * 0.6; r++) {
        const y = tip * 0.45 + r * (w + gap), x = s0 - 0.6 + n * (h + gap), i = n * 37 + r;
        if (rnd(i, 4) > ((y - tip * 0.4) / (tip * 0.32)) ** 1.2) continue;
        t += both((k) => strip(g, k, y, y + w, "#1b1c1e", x, x + h) + strip(g, k, y, y + w, "#000", x + h * 0.48, x + h * 0.52));
      }
      return plan(g, t);
    },
  },

  d: {
    label: "Big Dial",
    font: "Oswald",
    body(g) {
      const [cs, cz, h] = finSpot(g), z = at(g).word?.[1] ?? 0.3, R = Math.hypot(cs - at(g).cut + 0.15, cz - z), r0 = h / 2 + 0.2;
      const ring = (r, w) => `<circle cx="${cs}" cy="${-cz}" r="${r}" fill="none" stroke="${PAPER}" stroke-width="${w}"/>`;
      return side(g, `
${all(PAPER)}<circle cx="${cs}" cy="${-cz}" r="${R + 0.36}" fill="${INK}"/>${box(cs, -2, 17, 5, INK)}
${ring(R + 0.24, 0.06)}${dial(cs, cz, R, { num: 0, w: 1 })}${ring(r0 + 0.62, 0.045)}${ring(r0 + 0.72, 0.014)}
${g.kind === "tbm9" ? box(7.1, 0.4, 8.35, 1.04, INK) : g.kind === "da62" ? box(5.2, 0.14, 8.25, 0.64, INK) : ""}
${noseLogo(g)}${logo(cs, cz, h, INK, PAPER)}${own(g, PAPER)}${reg(g, "d", PAPER)}`);
    },
    engine: engine(INK, PAPER),
    plan: (g) => { const { s0, s1, tip } = g.wing, c = (s0 + s1) / 2, y = tip * 0.98, R = tip * 0.44; return plan(g, both((k) =>
      `<circle cx="${c}" cy="${-k * y}" r="${R + 0.34}" fill="${INK}"/><circle cx="${c}" cy="${-k * y}" r="${R + 0.22}" fill="none" stroke="${PAPER}" stroke-width="0.06"/>` + dial(c, k * y, R, { num: 0, w: 1.2 }))); },
  },

  e: {
    label: "Hold Short",
    font: "Oswald",
    body(g) {
      const { cut, line, word: W } = at(g), s = cut - 0.15, fin = [g.finLE + 1.25, g.crown + 0.42];
      const c = [[-1, line], [cut + 1, line], [g.finLE - 0.8, line + 0.1], fin];
      const run = (w, fill) => `<path d="${ribbon(...c, () => w)}" fill="${fill}"/>`;
      const bar = (x) => box(x, -2, x + 0.055, g.crown + 0.6, YELLOW);
      let dashes = "";
      for (let z = -1.4; z < g.crown + 0.5; z += 0.22) dashes += box(s + 0.32, z, s + 0.375, z + 0.11, YELLOW) + box(s + 0.43, z, s + 0.485, z + 0.11, YELLOW);
      // The title is a taxiway sign on every aircraft: yellow on black.
      const sign = W ? `<rect x="${W[0] - W[2] * 0.4}" y="${-(W[1] + W[2] * 1.08)}" width="${W[2] * 7.95}" height="${W[2] * 1.4}" fill="${INK}" stroke="${YELLOW}" stroke-width="${W[2] * 0.075}"/>` : "";
      return side(g, `
${all(PAPER)}${box(s, -2, 17, 5, INK)}${bar(s + 0.1)}${bar(s + 0.21)}${dashes}
${run(0.14, INK)}${run(0.07, YELLOW)}${sign}
${noseLogo(g)}${finLogo(g, YELLOW)}${word(g, YELLOW)}${reg(g, "e", PAPER)}`);
    },
    engine: engine(INK, YELLOW, YELLOW),
    plan: (g) => { const y = g.wing.tip * 0.56, { s0, s1 } = g.wing; return plan(g, both((k) => {
      let d = "";
      for (let x = s0 - 0.8; x < s1 + 0.8; x += 0.36) for (const o of [0.52, 0.7]) d += strip(g, k, y + o, y + o + 0.09, YELLOW, x, x + 0.18);
      return strip(g, k, y, 12, INK) + strip(g, k, y + 0.14, y + 0.23, YELLOW) + strip(g, k, y + 0.32, y + 0.41, YELLOW) + d;
    })); },
  },
};
