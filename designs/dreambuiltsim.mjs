// DreamBuiltSim livery variants, from dreambuiltsim.com: ink black and warm
// paper white, Oswald capitals, the hexagon instrument logo
// (brand/dreambuiltsim-logo.svg), the split-flap board and the site's
// taxiway-marking yellow.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { P, ROOT, svg, box, title, ribbon, doors, finFit } from "./common.mjs";

export const name = "DreamBuiltSim";
export const INK = "#070707", PAPER = "#f4f3ed", FLAP = "#1b1c1e", FLAP_INK = "#f3f0e7", YELLOW = "#efc100";

// The logo: hexagon 806.3 tall, 698.3 wide, centred at (500, 421.5).
export const HEX = { w: 0.866, h: 1.0 };
const ART = readFileSync(join(ROOT, "brand/dreambuiltsim-logo.svg"), "utf8").replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");
// line: the drawing, bg: the hexagon behind it ("none" leaves the paint).
export function logo(s, z, height, line = INK, bg = "none") {
  const k = height / 806.3;
  return `<g class="flip"><g transform="translate(${s} ${-z}) scale(${k}) translate(-500 -421.5)">
<polygon points="500,18.3 849.2,219.9 849.2,623 500,824.6 150.8,623 150.8,219.9" fill="${bg}"/>${ART.replaceAll("#070707", line)}</g></g>`;
}
const finLogo = (g, line, bg, opts = {}) => logo(...finFit(g, HEX, { margin: 0.2, max: 4.4, ...opts }), line, bg);

const finBox = (g, fill) => box(g.finLE - (g.dorsal ?? 1.5), g.crown + 0.3, g.L + 2, g.finTop + 1, fill);
const whole = (g, fill) => box(-1, -6, g.L + 2, g.finTop + 1, fill);
const doorDecals = (g, line = INK, bg = "none") => {
  const d = doors(g);
  return logo(d.fwd[0] - 0.62, 2.25, 0.66, line, bg) + logo(d.aft[0] - 0.62, 2.25, 0.66, line, bg);
};
// The title; g.word moves it on types whose windows or propellers need it.
const WORD = { s: 6.6, z: 2.02, size: 1.12, flap: 1 };
const wordmark = (g, fill) => { const w = g.word ?? WORD; return word(w.s, w.z, w.size, fill); };
const word = (s, z, size, fill, weight = 600, spacing = 0.06) =>
  title(s, z, size, [["DREAMBUILTSIM", fill, weight]], { family: "Oswald", spacing });

const engine = (body, band) => (g) => {
  const e = g.engine;
  return svg(box(e.s0 - 1, e.z0 - 1, e.s1 + 1, e.z1 + 1, body) + box(e.s0 - 1, e.z0 - 1, e.s0 + 0.42, e.z1 + 1, band));
};
const sharklet = (fill, line, bg = "none") => (g) => {
  const k = g.sharklet;
  return svg(box(k.s0 - 1, k.z0 - 1, k.s1 + 1, k.z1 + 1, fill) +
    logo(k.s0 + 0.62 * (k.s1 - k.s0), k.z0 + 0.55 * (k.z1 - k.z0), 1.1, line, bg));
};

// The hexagon's 60 degree edge: a band leaning aft as it rises, s at z = 0.
export const LEAN = 1 / Math.sqrt(3);
const slant = (g, s, w, fill) => {
  const z0 = -6, z1 = g.finTop + 1, at = (x, z) => [x + z * LEAN, z];
  return `<path d="${P`M ${at(s, z0)} L ${at(s, z1)} L ${at(s + w, z1)} L ${at(s + w, z0)} Z`}" fill="${fill}"/>`;
};

// Split-flap tiles, one per letter. The row is one flip group, so the whole
// word mirrors together and reads correctly on starboard.
export function flaps(s, z, text, w, h, gap) {
  const tiles = [...text].map((c, i) => {
    const x = s + i * (w + gap);
    return `<rect x="${x}" y="${-z - h}" width="${w}" height="${h}" rx="${h * 0.053}" fill="${FLAP}"/>
<text x="${x + w / 2}" y="${-z - h * 0.2}" font-size="${h * 0.74}" text-anchor="middle" fill="${FLAP_INK}" font-weight="600" style="font-family:Oswald">${c}</text>
<rect x="${x}" y="${-z - h * 0.513}" width="${w}" height="${h * 0.027}" fill="#000"/>`;
  }).join("");
  return `<g class="flip">${tiles}</g>`;
}

export const variants = {
  // A: paper front, ink rear cut on the hexagon's 60 degree edge, two echo lines.
  a: {
    label: "Hex Cut",
    font: "Oswald",
    body(g) {
      const s = g.finLE - 5.2;
      return svg(`
${whole(g, PAPER)}
${slant(g, s, 30, INK)}${slant(g, s - 0.75, 0.38, INK)}${slant(g, s - 1.3, 0.14, INK)}
${finLogo(g, PAPER)}
${logo(doors(g).fwd[0] - 0.62, 2.25, 0.66)}
${wordmark(g, INK)}`);
    },
    engine: engine(INK, PAPER),
    sharklet: sharklet(INK, PAPER),
  },

  // B: the site at night. All ink, paper title, the logo as a paper badge.
  b: {
    label: "Night Rig",
    font: "Oswald",
    body(g) {
      return svg(`
${whole(g, INK)}
${box(-1, 0.86, g.L + 2, 0.92, PAPER)}
${finLogo(g, INK, PAPER)}
${doorDecals(g, INK, PAPER)}
${wordmark(g, PAPER)}`);
    },
    engine: engine(INK, PAPER),
    sharklet: sharklet(PAPER, INK),
  },

  // C: the split-flap board from the front page as the title.
  c: {
    label: "Split-Flap",
    font: "Oswald",
    body(g) {
      const W = g.word ?? WORD, k = W.flap;
      const row = flaps(W.s - 0.1, W.z - 0.04, "DREAMBUILTSIM", 0.72 * k, 0.94 * k, 0.07 * k);
      return svg(`
${whole(g, PAPER)}
${box(-1, -6, g.L + 2, -0.45, INK)}
${finBox(g, INK)}
${finLogo(g, PAPER)}
${logo(doors(g).fwd[0] - 0.62, 2.25, 0.66)}
${row}`);
    },
    engine: engine(INK, PAPER),
    sharklet: sharklet(INK, PAPER),
  },

  // D: the instrument itself, oversized: the logo's rings and ticks spread from
  // the fin over an ink rear fuselage.
  d: {
    label: "Big Dial",
    font: "Oswald",
    body(g) {
      const [cs, cz, h] = finFit(g, HEX, { margin: 0.2, max: 3.4 });
      const R = [h / 2 + 0.9, h / 2 + 1.25, h / 2 + 2.6, h / 2 + 4.6];
      const W = [0.06, 0.2, 0.1, 0.06];
      const rings = R.map((r, i) => `<circle cx="${cs}" cy="${-cz}" r="${r}" fill="none" stroke="${PAPER}" stroke-width="${W[i]}"/>`).join("");
      const ticks = [...Array(72)].map((_, i) => {
        const a = (i * 5 * Math.PI) / 180, major = i % 6 === 0, r0 = R[3] - (major ? 0.75 : 0.35);
        const p = (r) => [cs + r * Math.cos(a), cz + r * Math.sin(a)];
        return `<path d="${P`M ${p(r0)} L ${p(R[3])}`}" stroke="${PAPER}" stroke-width="${major ? 0.16 : 0.06}"/>`;
      }).join("");
      const edge = R[3] + 0.9;
      return svg(`
${whole(g, PAPER)}
<circle cx="${cs}" cy="${-cz}" r="${edge + 0.5}" fill="${INK}"/>
<circle cx="${cs}" cy="${-cz}" r="${edge + 0.17}" fill="none" stroke="${PAPER}" stroke-width="0.18"/>
${rings}${ticks}
${logo(cs, cz, h, INK, PAPER)}
${logo(doors(g).fwd[0] - 0.62, 2.25, 0.66)}
${wordmark(g, INK)}`);
    },
    engine: engine(PAPER, INK),
    sharklet: sharklet(INK, PAPER),
  },

  // E: taxiway markings. A black-edged yellow centreline that turns up the fin,
  // and a runway holding position marking around the rear fuselage.
  e: {
    label: "Hold Short",
    font: "Oswald",
    body(g) {
      const c = [[-1, 0.95], [g.finLE - 3, 0.95], [g.finLE - 1.2, 1.2], [g.finLE + 0.6, g.crown + 0.7]];
      const line = (w, fill) => `<path d="${ribbon(...c, () => w)}" fill="${fill}"/>`;
      const s = doors(g).aft[0] - 3.4, z0 = -6, z1 = g.crown + 0.4;
      const solid = (x) => box(x, z0, x + 0.16, z1, YELLOW);
      let dashes = "";
      for (let z = -2; z < z1; z += 0.8) dashes += box(s + 0.86, z, s + 1.02, z + 0.4, YELLOW) + box(s + 1.18, z, s + 1.34, z + 0.4, YELLOW);
      return svg(`
${whole(g, PAPER)}
${finBox(g, INK)}
${line(0.46, INK)}${line(0.2, YELLOW)}
${box(s, z0, s + 1.56, z1, INK)}${solid(s + 0.22)}${solid(s + 0.54)}${dashes}
${finLogo(g, PAPER)}
${logo(doors(g).fwd[0] - 0.62, 2.25, 0.66)}
${wordmark(g, INK)}`);
    },
    engine: engine(INK, YELLOW),
    sharklet: sharklet(INK, YELLOW),
  },
};
