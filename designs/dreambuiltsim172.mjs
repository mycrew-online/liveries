// DreamBuiltSim on the MSFS 2024 Cessna 172 G1000 (asobo_c172sp_g1000): the
// five designs of designs/dreambuiltsim.mjs scaled to a high-wing single.
// Geometry and frames as designs/mycrew172.mjs: s = metres aft of the cowl
// front, z = model Z; plan = view from below, nose left, port up.
//
// The art is a decal over the stock white paint: anything left transparent
// shows the stock aircraft. Registrations are placeholders.
import { P, svg, box, title, ribbon, finFit } from "./common.mjs";
import { INK, PAPER, YELLOW, HEX, LEAN, logo, flaps } from "./dreambuiltsim.mjs";

export const name = "DreamBuiltSim C172";

const side = (g, body) => svg(body, "", g.frames.body);
const plan = (g, body) => svg(body, "", g.frames.plan);
const blackStabs = (g) => plan(g, box(5.6, -2.2, g.L + 0.6, 2.2, INK));

// Outermost fin edges within 0.1 m of each row (the measured profile is noisy).
const finEdges = (g) => ({ ...g, finProfile: g.finProfile.map(([z]) => {
  const near = g.finProfile.filter((r) => Math.abs(r[0] - z) <= 0.1);
  return [z, Math.min(...near.map((r) => r[1])), Math.max(...near.map((r) => r[2]))];
}) });
// The logo on the upper fin, the registration below it on the fixed fin, clear of the rudder hinge.
const finSpot = (g) => finFit(finEdges(g), HEX, { max: 0.62, min: 0.2, step: 0.01, margin: 0.07, zMin: 0.7, topGap: 0.06 });
const finLogo = (g, line, bg) => logo(...finSpot(g), line, bg);
const finReg = (text, fill) => title(6.79, 0.47, 0.13, [[text, fill, 500]], { family: "Oswald", spacing: 0.006, anchor: "middle" });
const cowlLogo = (line = INK, bg = "none") => logo(0.62, -0.13, 0.42, line, bg);
// The title on the aft fuselage, behind the cabin; the stabiliser starts at s 6.05.
const wordmark = (size, fill, s = 3.86, z = -0.1) =>
  title(s, z, size, [["DREAMBUILTSIM", fill, 600]], { family: "Oswald", spacing: 0.06 * size });

// Everything above the fuselage's upper edge from the dorsal fillet aft.
const finPaint = (g) => `<path d="${P`M ${[4.1, 0.24]} L ${[6.2, 0.13]} L ${[g.L + 0.6, 0.08]} L ${[g.L + 0.6, g.finTop + 0.4]} L ${[4.1, g.finTop + 0.4]} Z`}" fill="${INK}"/>`;
// A band leaning aft at the hexagon's 60 degrees, s at z = 0.
const slant = (g, s, w) => {
  const z0 = -1.6, z1 = g.finTop + 0.4, at = (x, z) => [x + z * LEAN, z];
  return `<path d="${P`M ${at(s, z0)} L ${at(s, z1)} L ${at(s + w, z1)} L ${at(s + w, z0)} Z`}" fill="${INK}"/>`;
};

// Wing paint (plan view), mirrored to both wings. draw(sign) returns art for one side.
const both = (draw) => draw(1) + draw(-1);
// A slanted chordwise band on one wing: from span y0 to y1 at the leading edge, raked outward going aft.
const RAKE = 0.577;
const rake = (sg, y0, y1, fill) => {
  const a = 1.2, b = 3.3, at = (x, y) => [x, sg * (y + (x - a) * RAKE)];
  return `<path d="${P`M ${at(a, y0)} L ${at(b, y0)} L ${at(b, y1)} L ${at(a, y1)} Z`}" fill="${fill}"/>`;
};
// Deterministic scatter in [0, 1).
export const rnd = (i, k) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
const hexPts = (s, z, r) => [...Array(6)].map((_, k) => { const a = (Math.PI / 3) * k + Math.PI / 6; return `${(s + r * Math.cos(a)).toFixed(3)},${(-(z + r * Math.sin(a))).toFixed(3)}`; }).join(" ");
// A hexagon outline lattice over (s0..s1, z0..z1); show(s, z) gives the opacity.
export function lattice(s0, s1, z0, z1, r, stroke, w, show) {
  const dx = r * Math.sqrt(3), dz = r * 1.5; let out = "";
  for (let row = 0; z0 + row * dz < z1; row++) for (let col = 0; s0 + col * dx < s1; col++) {
    const s = s0 + col * dx + (row % 2 ? dx / 2 : 0), z = z0 + row * dz, o = show(s, z, row * 97 + col);
    if (o > 0) out += `<polygon points="${hexPts(s, z, r * 0.93)}" fill="none" stroke="${stroke}" stroke-width="${w}" opacity="${o.toFixed(2)}"/>`;
  }
  return out;
}
// A compass card: rings and ticks, numerals in tens of degrees. rot turns the
// card; label maps an unturned angle (tens of degrees) to its numeral.
export function dial(cs, cz, R, { ink = PAPER, num = 0.26, w = 1, rot = 0, label = (n) => n } = {}) {
  const at = (r, a) => [cs + r * Math.cos(a), cz + r * Math.sin(a)];
  let out = `<circle cx="${cs}" cy="${-cz}" r="${R}" fill="none" stroke="${ink}" stroke-width="${0.02 * w}"/><circle cx="${cs}" cy="${-cz}" r="${R + 0.1 * w}" fill="none" stroke="${ink}" stroke-width="${0.05 * w}"/>`;
  for (let d = 0; d < 360; d += 5) {
    const a = ((d + rot) * Math.PI) / 180, major = d % 10 === 0;
    out += `<path d="${P`M ${at(R - (major ? 0.17 : 0.09) * w, a)} L ${at(R, a)}`}" stroke="${ink}" stroke-width="${(major ? 0.035 : 0.016) * w}"/>`;
    if (d % 30 === 0 && num) { const [s, z] = at(R - 0.17 * w - num * 0.62, a); out += title(s, z - num * 0.4, num, [[String(label(d / 10)), ink, 600]], { family: "Oswald", anchor: "middle" }); }
  }
  return out;
}
const GHOST = "#34343c";

export const variants = {
  // A: ink rear cut at 60 degrees with echo stripes, hexagons breaking off the
  // cut; ink outer wings with the same rake.
  a: {
    label: "Hex Cut",
    font: "Oswald",
    body: (g) => side(g, `
${slant(g, 3.62, 9)}${slant(g, 3.38, 0.13)}${slant(g, 3.2, 0.07)}${slant(g, 3.07, 0.03)}
${lattice(4.0, 8.4, -0.7, 1.6, 0.17, PAPER, 0.012, (s, z) => (z > 0.4 || s < 7 ? 0 : Math.min(0.9, 0.4 + (s - 7) * 1.2)))}
${cowlLogo()}
${finLogo(g, PAPER)}
${wordmark(0.285, PAPER, 3.88, -0.11)}
${finReg("OK-DBP", PAPER)}`),
    plan: (g) => plan(g, box(5.6, -2.2, g.L + 0.6, 2.2, INK) + both((k) => rake(k, 3.1, 7, INK) + rake(k, 2.83, 2.96, INK) + rake(k, 2.69, 2.75, INK))),
  },

  // B: all ink. A huge tone-on-tone compass card behind the title and across
  // the wings, paper hairline, paper wing tips and flaps (flaps take no paint:
  // blender/c172.py).
  b: {
    label: "Night Rig",
    font: "Oswald",
    body: (g) => side(g, `
${box(-0.5, -1.6, 8.5, 2, INK)}
${dial(4.9, 0.05, 1.75, { ink: GHOST, num: 0.3, w: 1.4 })}${dial(4.9, 0.05, 0.95, { ink: GHOST, num: 0, w: 1 })}
<path d="${ribbon([-0.5, -0.36], [2, -0.4], [4.5, -0.33], [g.L + 0.6, -0.14], () => 0.024)}" fill="${PAPER}"/>
${cowlLogo(INK, PAPER)}
${finLogo(g, INK, PAPER)}
${wordmark(0.285, PAPER, 3.84)}
${finReg("OK-DBQ", PAPER)}`),
    plan: (g) => plan(g, `<clipPath id="noflaps">${box(-0.5, -5.8, 2.63, 5.8, INK)}${box(3.4, -5.8, 8.5, 5.8, INK)}${box(2.6, -0.55, 3.5, 0.55, INK)}${box(2.6, 2.72, 3.5, 5.8, INK)}${box(2.6, -5.8, 3.5, -2.72, INK)}</clipPath><g clip-path="url(#noflaps)">` + box(-0.5, -5.8, 8.5, 5.8, INK) + both((k) => `<g>${dial(2.3, k * 3.0, 1.5, { ink: GHOST, num: 0, w: 1.4 })}</g>` + rake(k, 4.0, 4.04, PAPER) + rake(k, 4.2, 7, PAPER)) + "</g>"),
  },

  // C: the whole tail is a split-flap board, breaking up into single flaps
  // towards the cabin; the title is the row that has settled.
  c: {
    label: "Split-Flap",
    font: "Oswald",
    body(g) {
      const w = 0.15, h = 0.232, gap = 0.013, s0 = 3.8, z0 = -0.18, CH = "ABCDEFGHIKLMNOPRSTUVWXYZ0123456789";
      let board = "";
      for (let r = -2; r < 8; r++) for (let c = -9; c < 28; c++) {
        const s = s0 + c * (w + gap), z = z0 + r * (h + gap), i = (r + 3) * 61 + c + 10;
        if (r === 0 && c >= -1 && c < 14) continue; // clear space around the title
        const t = Math.min(1, Math.max(0, (s - 2.3) / 3.2)); // density grows aft
        if (s < 6.05 && rnd(i, 1) > t ** 1.6 * 0.95) continue;
        const quiet = s > 6.4 && z > 0.3; // logo and registration
        const ch = quiet || rnd(i, 2) < 0.35 ? " " : CH[Math.floor(rnd(i, 3) * CH.length)];
        board += `<g opacity="1">${flaps(s, z, ch, w, h, gap).replace("#f3f0e7", "#6f6f76")}</g>`;
      }
      return side(g, `
${box(6.05, -1.6, 8.5, 2, "#050505")}${board}
${cowlLogo()}
${finLogo(g, INK, PAPER)}
${flaps(s0, z0, "DREAMBUILTSIM", w, h, gap)}
${finReg("OK-DBR", PAPER)}`);
    },
    plan(g) {
      const w = 0.316, h = 0.44, gap = 0.028; let t = "";
      for (let c = 0; c < 6; c++) for (let r = 0; r < 14; r++) {
        const y = 2.8 + r * (w + gap), x = 1.3 + c * (h + gap) * 0.8, i = c * 31 + r;
        if (rnd(i, 4) > ((y - 2.3) / 2.1) ** 1.3) continue;
        t += both((k) => { const y0 = k > 0 ? y : -y - w; return box(x, y0, x + h * 0.76, y0 + w, "#1b1c1e") + box(x + h * 0.37, y0, x + h * 0.39, y0 + w, "#000"); });
      }
      return plan(g, box(5.6, -2.2, g.L + 0.6, 2.2, INK) + t);
    },
  },

  // D: the instrument swallows the back half: a compass card centred on the
  // fin logo, its scale just behind the cabin and reading 24 (LKPR's runway); matching arcs on the wings.
  d: {
    label: "Big Dial",
    font: "Oswald",
    body(g) {
      const [cs, cz, h] = finSpot(g), R = 3.72;
      const ring = (r, w) => `<circle cx="${cs}" cy="${-cz}" r="${r}" fill="none" stroke="${PAPER}" stroke-width="${w}"/>`;
      return side(g, `
<circle cx="${cs}" cy="${-cz}" r="${R + 0.42}" fill="${INK}"/>
${ring(R + 0.3, 0.07)}${dial(cs, cz, R, { num: 0.25, w: 1.25, rot: 19, label: (n) => (n + 6) % 36 || 36 })}
${ring(1.02, 0.05)}${ring(1.12, 0.014)}
${logo(cs, cz, h, INK, PAPER)}
${cowlLogo()}
${wordmark(0.218, PAPER, 4.36, -0.115)}
${finReg("OK-DBS", PAPER)}`);
    },
    plan: (g) => plan(g, box(5.6, -2.2, g.L + 0.6, 2.2, INK) + both((k) =>
      `<circle cx="2.3" cy="${-k * 7.2}" r="3.9" fill="${INK}"/><circle cx="2.3" cy="${-k * 7.2}" r="3.76" fill="none" stroke="${PAPER}" stroke-width="0.07"/>` + dial(2.3, k * 7.2, 3.45, { num: 0, w: 1.4 }))),
  },

  // E: airfield markings. Ink rear behind a runway holding position marking,
  // the title as a taxiway location sign (yellow on black, yellow border), the
  // yellow centreline running from the cowl through it all onto the fin; the
  // same markings across the wings.
  e: {
    label: "Hold Short",
    font: "Oswald",
    body(g) {
      const c = [[-0.5, -0.4], [3.6, -0.56], [5.9, -0.42], [6.75, 0.36]];
      const line = (w, fill) => `<path d="${ribbon(...c, () => w)}" fill="${fill}"/>`;
      const s = 3.2, z0 = -1.6, z1 = 1, bar = (x) => box(x, z0, x + 0.055, z1, YELLOW);
      let dashes = "";
      for (let z = -0.9; z < z1; z += 0.2) dashes += box(s + 0.3, z, s + 0.355, z + 0.1, YELLOW) + box(s + 0.41, z, s + 0.465, z + 0.1, YELLOW);
      return side(g, `
${box(s, z0, 8.5, 2, INK)}${bar(s + 0.08)}${bar(s + 0.19)}${dashes}
${line(0.12, INK)}${line(0.06, YELLOW)}
<rect x="3.83" y="-0.155" width="1.92" height="0.315" fill="${INK}" stroke="${YELLOW}" stroke-width="0.022"/>
${cowlLogo()}
${finLogo(g, YELLOW)}
${wordmark(0.235, YELLOW, 3.93, -0.112)}
${finReg("OK-DBT", PAPER)}`);
    },
    plan: (g) => plan(g, box(5.6, -2.2, g.L + 0.6, 2.2, INK) + both((k) => {
      const b = (y, w, f) => box(1.2, Math.min(k * y, k * (y + w)), 3.3, Math.max(k * y, k * (y + w)), f);
      let d = "";
      for (let x = 1.3; x < 3.2; x += 0.34) for (const y of [3.52, 3.7]) d += box(x, Math.min(k * y, k * (y + 0.09)), x + 0.17, Math.max(k * y, k * (y + 0.09)), YELLOW);
      return b(3.0, 4, INK) + b(3.14, 0.09, YELLOW) + b(3.32, 0.09, YELLOW) + d;
    })),
  },
};
