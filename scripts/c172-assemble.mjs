// Puts compiled C172 livery parts together as a livery package (see the
// compile step of scripts/c172-package.sh, which sets the environment):
//   node scripts/c172-assemble.mjs <compiled GroundVehicles dir> <out package dir>
// Env: BRAND (design prefix), OWNER (livery folder and name prefix),
// LIVERIES ("v:REG:Name v:REG:Name ..."). Thumbnails from work/c172/verify.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "../designs/common.mjs";
import { forget, forgetShapes, LODS, MOVING, writeLod } from "./c172-lods.mjs";

const [built, out] = process.argv.slice(2);
const { BRAND, OWNER, LIVERIES, C172_MOVING } = process.env;
// C172_MOVING=parts adds the close-up moving layer; unset = fixed paint only.
// The rudder, elevator, trim tab and ailerons are painted on their own parts at
// every distance, and only there. Fixed paint for them stayed level above the
// drooping elevator and lay across the stripe at the rudder foot, and bared one
// side of a turned rudder. The sim merges paint model by model and by part name,
// and drops a whole file when one name is missing: the simpler models call their
// parts x1_RUDDER, x2_RUDDER....
const TAIL = { 40000: 0, 24000: 0, 14000: 0, 8000: 0.001, 5000: 0.002, 3000: 0.005, 1800: 0.01, 1000: 0.02 };
const WING = { 16000: 0, 9000: 0, 6000: 0, 4000: 0.001, 2500: 0.002, 1500: 0.005, 900: 0.01, 600: 0.02 };
const split = (part, n) => {
  if (part !== "airframe" || !C172_MOVING) return [[part, {}]];
  return [[part, { keep: (k) => !MOVING.some((h) => h.re.test(k)) }], ...["tail", "wing_left", "wing_right"].map((p) => {
    const attach = MOVING.filter((h) => h.part === p).map((h) => ({ ...h, id: h.id.replace("x0_", `x${n}_`) })), steps = p === "tail" ? TAIL : WING;
    return [p, { attach, steps, max: Number(Object.keys(steps).sort((x, y) => y - x)[n]), keep: (k) => attach.some((h) => h.re.test(k)) }];
  })];
};
const liveries = LIVERIES.split(/ (?=[a-z]:)/).map((l) => l.split(":"));
const BASE = `SimObjects/Airplanes/asobo_c172sp_g1000/Liveries/${OWNER}`;

rmSync(out, { recursive: true, force: true });
for (const [v, reg, name] of liveries) {
  const L = join(out, BASE, `${BRAND}-c172-${reg.toLowerCase()}`);
  for (const part of ["airframe", "door_copilot", "tail"]) {
    forget();
    const src = join(built, `TMP_${v}_${part}`, "model");
    if (!existsSync(src)) continue;
        // With LOD00 only the decals vanished at a distance; LOD01..LOD03 fixed
    // that. The stock lower LODs have no door/rudder nodes, so the airframe's
    // far LODs use the all-model-space export (TMP_<v>_far), standing further
    // off the skin with distance (c172-lods.mjs).
    const farSrc = part === "airframe" ? join(built, `TMP_${v}_far`, "model") : src;
    for (const [n, o] of Object.entries(LODS)) { forgetShapes(); for (const [to, how] of split(part, n)) {
      // Some designs paint no wings, or no trim tab.
      const has = JSON.parse(readFileSync(join(src, "LIVERY_LOD00.gltf"))).nodes.some((q) => !how.keep || how.keep(q.name));
      if (!has) continue;
      mkdirSync(join(L, "model." + to), { recursive: true });
      const r = writeLod(join(n === "0" ? src : farSrc, "LIVERY_LOD00.gltf"), join(L, "model." + to, `LIVERY_LOD0${n}`), { ...o, ...how });
      console.log(`${name} ${to} LOD0${n}: ${r.tris} triangles, ${(r.bytes / 1e6).toFixed(1)} MB`);
    } }
  }
  cpSync(join(built, `TMP_${v}_airframe`, "texture"), join(L, "texture"), { recursive: true });
  cpSync(join(ROOT, "work/c172/verify", `${BRAND}172-${v}`, "thumbnail"), join(L, "thumbnail"), { recursive: true });
  writeFileSync(join(L, "livery.cfg"), `[Version]\nmajor = 1\nminor = 0\n\n[General]\nname = "${OWNER} ${name} ${reg}"\n`);
}

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
walk(out);
// Windows FILETIME: 100 ns ticks since 1601.
const ft = (ms) => Number(BigInt(Math.round(ms)) * 10000n + 116444736000000000n);
const content = files.map((p) => ({ path: relative(out, p).replaceAll("\\", "/"), size: statSync(p).size, date: ft(statSync(p).mtimeMs) }));
writeFileSync(join(out, "layout.json"), JSON.stringify({ content }, null, 2));
const total = content.reduce((a, c) => a + c.size, 0);
writeFileSync(join(out, "manifest.json"), JSON.stringify({
  dependencies: [], content_type: "LIVERY", title: `${OWNER} Cessna 172 G1000 Liveries`, manufacturer: "Cessna",
  creator: OWNER === "DreamBuiltSim" ? "WANTED.solutions s.r.o. | dreambuiltsim.com" : `${OWNER} | MyCrew.online`, package_version: "1.0.0", minimum_game_version: "1.6.30",
  minimum_compatibility_version: "6.30.0.164", export_type: "Community", builder: "Microsoft Flight Simulator 2024",
  package_order_hint: "SIMOBJECTS_PATCH", release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  total_package_size: String(total).padStart(20, "0"),
}, null, 2));
console.log("assembled", out, content.length, "files", total, "bytes");
