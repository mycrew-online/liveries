// KNKTR on the MSFS 2024 Cessna 172 G1000 (asobo_c172sp_g1000). Logo and
// layout after the club's side-view sheet (kntr-livery, knktr_cessna152_livery):
// white aircraft, the colour wordmark on the aft fuselage behind the cabin.
// Geometry and frames as designs/mycrew172.mjs: s = metres aft of the cowl
// front, z = model Z; plan = view from below, nose left, port up.
//
// The art is a decal over the stock white paint: anything left transparent
// shows the stock aircraft. Registrations are placeholders.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { P, svg, box, title, ribbon, swell, finFit, MC_HEX, mycrewLogo, ROOT } from "./common.mjs";

export const name = "KNKTR C172";
const INK = "#1d1d1f", RED = "#b3122e", GREEN = "#0d5c3a", GOLD = "#D4AF37", WHITE = "#ffffff", FROST = "#9cc3e0";
const NAVY = "#1A2436", MC_GOLD = "#D4AF37";

const side = (g, body) => svg(body, "", g.frames.body);
const plan = (g, body) => svg(body, "", g.frames.plan);

// The colour wordmark (brand/knktr-logo.svg, 458.17 x 142.25 units). Its
// letters multiply over each other inside an isolated group, so the overlaps
// look the same on any background. Class names prefixed to stay unique.
const KN = { w: 458.17, h: 142.25 };
const KN_ART = readFileSync(join(ROOT, "brand/knktr-logo.svg"), "utf8")
  .replace(/^<svg[^>]*>|<\/svg>\s*$/g, "")
  .replaceAll("cls-", "kn-");
// Centred at (s, z), `height` metres tall.
export function knktrLogo(s, z, height) {
  const k = height / KN.h;
  return `<g class="flip"><g transform="translate(${s} ${-z}) scale(${k}) translate(${-KN.w / 2} ${-KN.h / 2})">${KN_ART}</g></g>`;
}

// Wordmark on the aft fuselage behind the cabin, as on the club's sheet.
const sideLogo = (g, s = 4.42, z = -0.03, h = 0.34) => knktrLogo(s, z, h);
// Registration across the fin.
const finReg = (g, text, fill = INK, s = 6.98, z = 0.62, size = 0.17) =>
  title(s, z, size, [[text, fill, 600]], { family: "Outfit", spacing: 0.01, anchor: "middle" });

// The fin outline (measured edges, straight fits) as a closed path, a bit
// oversized so paint reaches the edges.
const finEdges = (g) => ({ ...g, finProfile: g.finProfile.map(([z]) => {
  const near = g.finProfile.filter((r) => Math.abs(r[0] - z) <= 0.1);
  return [z, Math.min(...near.map((r) => r[1])), Math.max(...near.map((r) => r[2]))];
}) });
// The tail colour: rises from the aft fuselage into the fin (as MyCrew's
// Navy Tail, started aft of the wordmark), with a swoosh on its leading edge.
function tailSweep(g) {
  const lo = [[4.9, -0.36], [5.6, -0.33], [6.2, -0.22], [g.L + 0.6, -0.12]];
  const hi = [[4.9, -0.36], [5.6, -0.28], [5.9, 0.1], [g.finLE + 0.1, g.finRoot + 0.02]];
  return {
    path: P`M ${lo[0]} C ${lo[1]} ${lo[2]} ${lo[3]} L ${[g.L + 0.6, g.finTop + 0.3]} L ${[g.finLE + 1.45, g.finTop + 0.3]} L ${hi[3]} C ${hi[2]} ${hi[1]} ${hi[0]} Z`,
    swoosh: ribbon(...hi.map(([s, z]) => [s - 0.05, z + 0.045]), swell(0.07, 0.8, 0.5)),
  };
}

// A six-armed snowflake centred at (s, z), radius r.
function snowflake(s, z, r, colour, rot = 0) {
  let d = "";
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k + rot, c = Math.cos(a), n = Math.sin(a);
    const at = (t, off) => [s + c * r * t - n * off, z + n * r * t + c * off];
    d += P`M ${[s, z]} L ${at(1, 0)} `;
    for (const t of [0.45, 0.72]) {
      const b = r * (t === 0.45 ? 0.32 : 0.22);
      d += P`M ${at(t, 0)} L ${at(t + b / r * 0.8, b)} M ${at(t, 0)} L ${at(t + b / r * 0.8, -b)} `;
    }
  }
  return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${(r * 0.12).toFixed(3)}" stroke-linecap="round"/>`;
}
// The classic Cessna sweep: stripes run from the spinner along the lower side,
// under the cabin, then rise over the tailcone onto the fin and taper to a
// point. Centre line as two cubics; stripes [colour, offset, width] in metres
// (offset + is up). Offsets and widths narrow together over the last `tip` of
// the length, so the bundle closes into one point.
const SWEEP = (g) => [
  [[-0.5, -0.3], [1.5, -0.46], [3.8, -0.4], [5.2, -0.3]],
  [[5.2, -0.3], [5.8, -0.25], [6.0, 0.12], [6.75, 0.82]],
];
function sweep(g, stripes, { tip = 0.22, N = 240 } = {}) {
  const segs = SWEEP(g);
  const at = (t) => {
    const k = Math.min(segs.length - 1, Math.floor(t * segs.length)), u = t * segs.length - k, v = 1 - u, [a, b, c, d] = segs[k];
    return [0, 1].map((i) => v * v * v * a[i] + 3 * v * v * u * b[i] + 3 * v * u * u * c[i] + u * u * u * d[i]);
  };
  const pts = [...Array(N + 1)].map((_, i) => {
    const t = i / N, [s, z] = at(t), [s2, z2] = at(Math.min(1, t + 1e-3)), [s1, z1] = at(Math.max(0, t - 1e-3));
    const len = Math.hypot(s2 - s1, z2 - z1) || 1, f = t < 1 - tip ? 1 : Math.sin(((1 - t) / tip) * Math.PI / 2);
    return { s, z, ns: -(z2 - z1) / len, nz: (s2 - s1) / len, f };
  });
  return stripes.map(([colour, off, w]) => {
    const edge = (o) => pts.map((p) => [p.s + p.ns * o * p.f, p.z + p.nz * o * p.f]);
    const ring = edge(off + w / 2).concat(edge(off - w / 2).reverse());
    return `<path d="M ${ring.map(([s, z]) => `${s.toFixed(3)} ${(-z).toFixed(3)}`).join(" L ")} Z" fill="${colour}"/>`;
  }).join("\n");
}
// The wordmark's letter colours, top to bottom.
const KN_COLOURS = ["#990033", "#ee4400", "#004477", "#7744ff", "#009977"];
const bundle = (colours, w = 0.03, gap = 0.012) =>
  colours.map((c, i) => [c, ((colours.length - 1) / 2 - i) * (w + gap), w]);

// Deterministic scatter in [0, 1).
const rnd = (i, k) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;

export const variants = {
  // A: white with the classic Cessna sweep in the wordmark's five colours,
  // the wordmark above it behind the cabin, registration on the fin.
  a: {
    label: "Pure",
    font: "Outfit",
    body: (g) => side(g, `
${sweep(g, bundle(KN_COLOURS))}
${sideLogo(g)}
${finReg(g, "OK-KTA", INK, 7.08, 0.5, 0.15)}`),
  },

  // B: Christmas. Red fin and stabilisers scattered with snow, a red and gold
  // ribbon along the side, frost snowflakes drifting over the white cabin,
  // and the Czech season's greeting on the cowl.
  b: {
    label: "Christmas",
    font: "Outfit",
    body(g) {
      // Frost flakes on a jittered grid over the white aft cabin.
      let flakes = "";
      for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) {
        const k = i * 3 + j, s = 2.7 + i * 0.42 + (rnd(k, 1) - 0.5) * 0.2, z = -0.12 + j * 0.2 + (rnd(k, 2) - 0.5) * 0.1;
        if (rnd(k, 9) < 0.35) continue;
        if (s > 3.7 && s < 5.15 && z < 0.22 && z > -0.28) continue; // wordmark
        if (s < 3.8 && z > 0.02) continue; // windows
        if (s > 5.0) continue; // the sweep rises here
        flakes += snowflake(s, z, 0.05 + rnd(k, 3) * 0.04, FROST, rnd(k, 4));
      }
      // Red snowflakes over the upper fin, above the registration and aft of
      // the sweep's tip.
      let finSnow = "";
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
        const k = i * 3 + j, z = 0.95 + j * 0.22 + (rnd(k, 5) - 0.5) * 0.06;
        const s = g.finLE + (z - g.finRoot) * 1.05 + 0.18 + i * 0.17 + (rnd(k, 6) - 0.5) * 0.06;
        if (rnd(k, 9) < 0.3 || s > g.L - 0.3 || z > g.finTop - 0.08) continue;
        finSnow += snowflake(s, z, 0.04 + rnd(k, 7) * 0.035, j % 2 ? FROST : RED, rnd(k, 8));
      }
      return side(g, `
${sweep(g, [[GREEN, 0.075, 0.025], [RED, 0, 0.09], [GOLD, -0.075, 0.025]])}
${finSnow}
${flakes}
${sideLogo(g)}
${title(0.24, 0.04, 0.17, [["Veselé Vánoce", RED, 600]], { family: "Fraunces" })}
${finReg(g, "OK-KTB", RED, 7.08, 0.5, 0.15)}`);
    },
  },

  // C: MyCrew x KNKTR. MyCrew's navy tail with the gold swoosh and its
  // hexagon on the fin, MyCrew on the cowl; the KNKTR wordmark on the white
  // aft fuselage between them.
  c: {
    label: "MyCrew × KNKTR",
    font: "Outfit",
    body(g) {
      const [ls, lz, lh] = finFit(finEdges(g), MC_HEX, { max: 0.6, min: 0.2, step: 0.01, margin: 0.08, zMin: 0.72, topGap: 0.06 });
      return side(g, `
${sweep(g, [[NAVY, 0.04, 0.07], [MC_GOLD, -0.035, 0.025]])}
${mycrewLogo(ls, lz, lh, { line: NAVY })}
${title(0.26, 0.03, 0.24, [["My", NAVY, 600], ["Crew", MC_GOLD, 600]], { family: "Outfit" })}
${sideLogo(g)}
${finReg(g, "OK-KTC", NAVY, 7.08, 0.5, 0.15)}`);
    },
  },
};
