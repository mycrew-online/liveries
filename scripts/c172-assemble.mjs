// Puts compiled C172 livery parts together as a livery package (see the
// compile step of scripts/c172-package.sh, which sets the environment):
//   node scripts/c172-assemble.mjs <compiled GroundVehicles dir> <out package dir>
// Env: BRAND (design prefix), OWNER (livery folder and name prefix),
// LIVERIES ("v:REG:Name v:REG:Name ..."). Thumbnails from work/c172/verify.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "../designs/common.mjs";

const [built, out] = process.argv.slice(2);
const { BRAND, OWNER, LIVERIES } = process.env;
const liveries = LIVERIES.split(/ (?=[a-z]:)/).map((l) => l.split(":"));
const LODS = [1, 2, 3];
const BASE = `SimObjects/Airplanes/asobo_c172sp_g1000/Liveries/${OWNER}`;

rmSync(out, { recursive: true, force: true });
for (const [v, reg, name] of liveries) {
  const L = join(out, BASE, `${BRAND}-c172-${reg.toLowerCase()}`);
  for (const part of ["airframe", "door_copilot", "tail"]) {
    const src = join(built, `TMP_${v}_${part}`, "model");
    if (!existsSync(src)) continue;
    mkdirSync(join(L, "model." + part), { recursive: true });
    for (const f of ["LIVERY_LOD00.gltf", "LIVERY_LOD00.bin"]) cpSync(join(src, f), join(L, "model." + part, f));
    // With LOD00 only the decals vanished at a distance; LOD01..LOD03 fixed
    // that. The stock lower LODs have no door/rudder nodes, so the airframe's
    // far LODs use the all-model-space export (TMP_<v>_far).
    const farSrc = part === "airframe" ? join(built, `TMP_${v}_far`, "model") : src;
    const gltf = readFileSync(join(farSrc, "LIVERY_LOD00.gltf"), "utf8");
    for (const n of LODS) {
      const lod = `LIVERY_LOD0${n}`;
      writeFileSync(join(L, "model." + part, lod + ".gltf"), gltf.split("LIVERY_LOD00.bin").join(lod + ".bin"));
      cpSync(join(farSrc, "LIVERY_LOD00.bin"), join(L, "model." + part, lod + ".bin"));
    }
  }
  cpSync(join(built, `TMP_${v}_airframe`, "texture"), join(L, "texture"), { recursive: true });
  cpSync(join(ROOT, "work/c172/verify", `${BRAND}172-${v}`, "thumbnail"), join(L, "thumbnail"), { recursive: true });
  writeFileSync(join(L, "livery.cfg"), `[Version]\nmajor = 1\nminor = 0\n\n[General]\nname = "${OWNER} ${name} ${reg}"\n\n[Selection]\nrequired_tags = "wheels"\n`);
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
  creator: `${OWNER} | MyCrew.online`, package_version: "1.0.0", minimum_game_version: "1.6.30",
  minimum_compatibility_version: "6.30.0.164", export_type: "Community", builder: "Microsoft Flight Simulator 2024",
  package_order_hint: "SIMOBJECTS_PATCH", release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  total_package_size: String(total).padStart(20, "0"),
}, null, 2));
console.log("assembled", out, content.length, "files", total, "bytes");
