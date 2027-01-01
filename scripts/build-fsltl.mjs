// Builds a brand's FSLTL AI-traffic liveries (TYPES below) as one
// package on top of fsltl-traffic-base. MSFS 2020 format; works in 2024.
//
//   node scripts/build-fsltl.mjs <fleet json> [--only fsltl-a320[-a]] [--skip-textures]
//
// Each type gets one SimObject folder with a [FLTSIM.n] per design variant,
// titled FSLTL_<BRAND>_<TYPE>_<Variant> so traffic tools can match them.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "../designs/common.mjs";
import { filetime, sidecar } from "./ktx2.mjs";

const BLENDER = "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe";
const TEXCONV = join(ROOT, "tools/texconv.exe");
const p = (...a) => join(ROOT, ...a).replaceAll("\\", "/");
const args = process.argv.slice(2);
const fleet = JSON.parse(readFileSync(args[0], "utf8"));
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const skipTextures = args.includes("--skip-textures");
// Only fill work/dds, no packaging: with --only, several builds can run side by
// side; one --skip-textures run then writes the package.
const texturesOnly = args.includes("--textures-only");

// type: base container, model xml, atlas name, texture fallbacks, ICAO type.
const TYPES = {
  "fsltl-a319": { base: "FSLTL_A319", model: "model.CFM\\FAIB_A319_CFM.xml", atlas: "FAIB_A319_CFM_T", fallbacks: ["TEXTURE.CFM", "TEXTURE"], icao: "A319" },
  "fsltl-a320": { base: "FSLTL_A320", model: "model.CFM_S\\FAIB_A320S_CFM.xml", atlas: "FAIB_A320_CFM_T", fallbacks: ["TEXTURE.CFM", "TEXTURE"], icao: "A320" },
  "fsltl-a321": { base: "FSLTL_A321", model: "model.CFM_S\\FAIB_A321S_CFM.xml", atlas: "FAIB_A321S_CFM_T", fallbacks: ["TEXTURE.CFM_S", "TEXTURE"], icao: "A321" },
  "fsltl-a20n": { base: "FSLTL_A20N", model: "model.CFML_S\\FAIB_A320S_CFML.xml", atlas: "FAIB_A320_CFML_T", fallbacks: ["TEXTURE.CFML_S", "TEXTURE"], icao: "A20N" },
  // Business jet: own design module, whitened template, 2K atlas, painted registrations.
  "fsltl-lj25": { base: "FSLTL_LJ25", model: "model\\HTAI_LEARJET_25_FSX.xml", atlas: "AILEAR25", fallbacks: ["texture"], icao: "LJ25",
    design: "wantedjet", posmap: "fsltl-lj25-2k", tpl: "texlj25-w", regs: ["OK-WJA", "OK-WJB", "OK-WJC", "OK-WJD"],
    maker: "Learjet", uiType: "Learjet 25", role: "Business Jet", parking: "RAMP" },
  // Business aircraft with painted wings (blender/bizref.py). biz: built only for
  // fleets that list them. hi: textures raised to 4K (the ones with lettering);
  // blank: the house decal layers, made transparent; reg: colour of the
  // registration the sim draws, per variant (else paper).
  "fsltl-lj25p": { biz: true, base: "FSLTL_LJ25", model: "model\\HTAI_LEARJET_25_FSX.xml", fallbacks: ["texture"], icao: "LJ25",
    parts: "fsltl-lj25", tpl: "texlj25-w", hi: "ailear25", regs: ["OK-DJA", "OK-DJB", "OK-DJC", "OK-DJD", "OK-DJE"],
    maker: "Learjet", uiType: "Learjet 25", role: "Twin Engine Jet", parking: "RAMP" },
  "fsltl-c25c": { biz: true, base: "FSLTL_Asobo_C25C", model: "model\\CJ4.xml", interior: "model\\CJ4_Cockpit.xml", icao: "C25C",
    hi: "fuselage", blank: ["CESSNA_CJ4_AIRFRAME_LIVERY_ALBD"], regs: ["OK-DJF", "OK-DJG", "OK-DJH", "OK-DJI", "OK-DJJ"],
    maker: "Cessna", uiType: "Citation CJ4", role: "Twin Engine Jet", parking: "RAMP" },
  "fsltl-b350": { biz: true, base: "FSLTL_Asobo_B350", model: "model\\KINGAIR_350I.XML", interior: "model\\KINGAIR_350I_interior.XML", icao: "B350",
    hi: "fuselage|_tail_", blank: ["KINGAIR350I_AIRFRAME_LIVERY_ALBD"], regs: ["OK-DJK", "OK-DJL", "OK-DJM", "OK-DJN", "OK-DJO"],
    reg: { a: "0xff070707", c: "0xff070707", d: "0xff070707", e: "0xff070707" },
    maker: "Beechcraft", uiType: "King Air 350i", role: "Twin Engine TurboProp", parking: "RAMP" },
  "fsltl-tbm9": { biz: true, base: "FSLTL_Asobo_TBM930", model: "model\\TBM930.xml", interior: "model\\TBM930_interior.xml", icao: "TBM9",
    hi: "plane", blank: ["TBM_930_AIRFRAME_DECALS_ALBD"], regs: ["OK-DJP", "OK-DJQ", "OK-DJR", "OK-DJS", "OK-DJT"],
    maker: "Daher", uiType: "TBM 930", role: "Single Engine TurboProp", parking: "RAMP" },
  "fsltl-208b": { biz: true, base: "FSLTL_Asobo_208B", model: "model\\208B_GRAND_CARAVAN_EX.xml", interior: "model\\208B_GRAND_CARAVAN_EX_INTERIOR.xml", icao: "C208",
    hi: "body", blank: ["CESSNA_208B_GRANDCARAVANEX_AIRFRAME_LIVERY_ALBD", "CESSNA_208B_GRANDCARAVANEX_AIRFRAME_DECAL_ALBD"], regs: ["OK-DJU", "OK-DJV", "OK-DJW", "OK-DJX", "OK-DJY"],
    reg: { a: "0xff070707", c: "0xff070707", d: "0xff070707", e: "0xff070707" },
    maker: "Cessna", uiType: "208B Grand Caravan EX", role: "Single Engine TurboProp", parking: "RAMP" },
  "fsltl-da62": { biz: true, base: "FSLTL_Asobo_DA62", model: "model\\DA62.xml", interior: "model\\DA62_INTERIOR.xml", icao: "DA62",
    hi: "body", blank: ["DA62_AIRFRAME_LIVERY_ALBD", "DA62_AIRFRAME_DECAL_ALBD"], regs: ["OK-DKA", "OK-DKB", "OK-DKC", "OK-DKD", "OK-DKE"],
    maker: "Diamond Aircraft", uiType: "DA62", role: "Twin Engine Prop", parking: "RAMP" },
  // Airliners beyond the Airbus family. opt: built only for fleets that list
  // them. same: takes another type's textures (the two ATRs share body and atlas).
  "fsltl-b738": { opt: true, base: "FSLTL_B738", model: "model.winglets\\FAIB7378W.xml", atlas: "FAIB_737_800_T", fallbacks: ["TEXTURE"], icao: "B738",
    maker: "Boeing", uiType: "Boeing 737-800" },
  "fsltl-at76": { opt: true, base: "FSLTL_AT76", model: "model\\ATR_72_600.xml", atlas: "OSP_ATR_72_500_T", fallbacks: ["texture"], icao: "AT76",
    maker: "ATR", uiType: "ATR 72-600", parking: "RAMP" },
  "fsltl-at75": { opt: true, same: "fsltl-at76", base: "FSLTL_AT75", model: "model\\ATR_72_500.xml", atlas: "OSP_ATR_72_500_T", fallbacks: ["texture"], icao: "AT75",
    maker: "ATR", uiType: "ATR 72-500", parking: "RAMP" },
};
const ASOBO_SHARED = ["Lights", "DetailMap", "AudioPanel", "Glass", "Planes_Generic"];

const run = (cmd, a) => execFileSync(cmd, a, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }).toString();
const blender = (script, a) => {
  const out = run(BLENDER, ["-b", "--factory-startup", "--python", p("blender", script), "--", ...a]);
  if (/Traceback|Error:/.test(out)) throw new Error(script + " failed:\n" + out.split("\n").filter((l) => /Error|Trace|line/.test(l)).join("\n"));
  return out;
};

// A small fully transparent texture for decal layers.
let blankDds;
function blank() {
  if (blankDds) return blankDds;
  const dir = p("work/dds/blank");
  mkdirSync(dir, { recursive: true });
  const tga = Buffer.alloc(18 + 64 * 64 * 4);
  tga[2] = 2; tga.writeUInt16LE(64, 12); tga.writeUInt16LE(64, 14); tga[16] = 32; tga[17] = 8;
  writeFileSync(join(dir, "blank.tga"), tga);
  run(TEXCONV, ["-nologo", "-y", "-f", "BC7_UNORM", "-m", "0", "-tgazeroalpha", "-o", dir, join(dir, "blank.tga")]);
  return (blankDds = join(dir, "blank.dds"));
}

const pkg = p("dist", `${fleet.brand}-fsltl-traffic`);
const air = join(pkg, "SimObjects/Airplanes");
const brandTag = fleet.brand.toUpperCase();

for (const [type, T] of Object.entries(TYPES)) {
  // fleet.fsltl lists the types a brand has designs for (all when absent).
  if (fleet.fsltl ? !fleet.fsltl.includes(type) : T.biz || T.opt) continue;
  const folder = `FSLTL_${T.icao}_${fleet.icao}`;
  const dir = join(air, folder);
  const variants = Object.entries(fleet.variants).filter(([v]) => !only || only === type || only === `${type}-${v}`);
  if (!variants.length) continue;
  const flts = [];
  for (const [v, label] of variants) {
    const design = `${T.design || (T.biz ? fleet.brand + "jet" : fleet.brand)}-${v}`;
    const code = `${fleet.icao}_${v.toUpperCase()}`;
    console.log(`== ${type} ${label}`);
    const art = p("work/art", `${design}-${type}`);
    const comp = p("work/comp", `${design}-${type}`);
    const comp2 = p("work/comp", `${design}-${type}-2k`);
    const thumbs = p("work/thumbs", `${design}-${T.same || type}`);
    const dds = p("work/dds", `${design}-${T.same || type}`);
    if (!skipTextures && !T.same) {
      run("node", [p("scripts/render-art.mjs"), design, type, art, "150"]);
      const tpl = T.tpl || (T.biz ? "tpl-" + type : "texfsltl");
      if (T.biz) {
        rmSync(comp, { recursive: true, force: true });
        blender("composite.py", [p("work/posmap", type + "-4k"), p("work", tpl), art, comp, "0.9", "4096", T.hi, "glass"]);
        if (!readdirSync(comp).length) throw new Error("nothing painted: " + type);
      } else {
        blender("composite.py", [p("work/posmap", T.posmap || `${type}-4k`), p("work", tpl), art, comp, ...(fleet.glass ? ["0.92", "0", "", "glass"] : [])]);
        if (!T.opt) blender("composite.py", [p("work/posmap", T.posmap || `${type}-2k`), p("work", tpl), art, comp2, "0.92"]);
      }
      blender("thumbs.py", [p("work", T.parts || type), thumbs, comp, p("work", tpl)]);
      rmSync(dds, { recursive: true, force: true });
      mkdirSync(dds, { recursive: true });
      for (const f of readdirSync(comp)) run(TEXCONV, ["-nologo", "-y", "-f", "BC7_UNORM", "-m", "0", "-o", dds, join(comp, f)]);
    }
    if (texturesOnly) continue;
    const tex = join(dir, `TEXTURE.${code}`);
    rmSync(tex, { recursive: true, force: true });
    mkdirSync(tex, { recursive: true });
    const put = (name, src) => {
      writeFileSync(join(tex, name + ".PNG.DDS"), readFileSync(src));
      writeFileSync(join(tex, name + ".PNG.DDS.json"), sidecar(["FL_BITMAP_COMPRESSION", "FL_BITMAP_MIPMAP"]));
    };
    for (const name of T.atlas ? [T.atlas] : readdirSync(dds).map((f) => f.replace(/\.dds$/i, "").toUpperCase())) put(name, join(dds, name.toLowerCase() + ".dds"));
    for (const name of T.blank || []) put(name, blank());
    const falls = [...(T.fallbacks || ["TEXTURE"]).map((f) => `..\\..\\${T.base}\\${f}`), ...(T.interior ? ASOBO_SHARED.map((f) => "..\\..\\..\\..\\texture\\" + f) : [])];
    writeFileSync(join(tex, "texture.cfg"), "[fltsim]\n" + falls.map((f, k) => `fallback.${k + 1}=${f}`).join("\n") + "\n");
    run(TEXCONV, ["-nologo", "-y", "-ft", "jpg", "-o", tex, join(thumbs, "thumbnail.png")]);
    flts.push({ code, label, color: T.interior && (T.reg?.[v] || "0xfff4f3ed"), reg: T.regs?.[Object.keys(fleet.variants).indexOf(v)] });
  }
  if (texturesOnly) continue;
  mkdirSync(join(dir, `MODEL.${fleet.icao}`), { recursive: true });
  writeFileSync(join(dir, `MODEL.${fleet.icao}`, "model.cfg"), `[model.options]
withExterior_showInterior=${T.interior ? "TRUE" : "FALSE"}
withExterior_showInterior_hideFirstLod=FALSE
withInterior_forceFirstLod=FALSE
withInterior_showExterior=FALSE

[models]
${T.interior ? "exterior" : "normal"}=..\\..\\${T.base}\\${T.model}
${T.interior ? `interior=..\\..\\${T.base}\\${T.interior}\n` : ""}`);
  writeFileSync(join(dir, "aircraft.cfg"), `[GENERAL]
icao_type_designator = "${T.icao}"

[VERSION]
major = 1
minor = 0

[VARIATION]
base_container = "..\\${T.base}"
` + flts.map(({ code, label, reg, color }, n) => `
[FLTSIM.${n}]
title = "FSLTL_${brandTag}_${T.icao}_${label}"
model = "${fleet.icao}"
texture = "${code}"
atc_airline = "${fleet.callsign}"
ui_manufacturer = "${T.maker || "Airbus"}"
ui_type = "${T.uiType || "Airbus " + T.icao}"
ui_variation = "${fleet.title} ${label}"
ui_typerole = "${T.role || "Commercial Airliner"}"
ui_createdby = "${fleet.creator}"
atc_parking_codes = "${fleet.icao}"
atc_parking_types = "${T.parking || "GATE,RAMP"}"
atc_heavy = 0
isairtraffic = 1
isuserselectable = 0
atc_id_enable = 1
icao_airline = "${fleet.icao}"${reg ? `
atc_id = "${reg}"` : ""}${color ? `
atc_id_color = "${color}"` : ""}
`).join(""));
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}
if (texturesOnly) process.exit(0);
const files = walk(pkg).filter((f) => !/[\\/](layout|manifest)\.json$/.test(f));
const content = files.map((f) => ({ path: relative(pkg, f).replaceAll("\\", "/"), size: statSync(f).size, date: Number(filetime(statSync(f).mtimeMs)) }));
writeFileSync(join(pkg, "layout.json"), JSON.stringify({ content }, null, 2));
writeFileSync(join(pkg, "manifest.json"), JSON.stringify({
  dependencies: [{ name: "fsltl-traffic-base", package_version: "1.0.0" }],
  content_type: "AIRCRAFT",
  title: `FSLTL ${fleet.title} Traffic Liveries`,
  manufacturer: "Airbus",
  creator: fleet.creator,
  package_version: fleet.version,
  minimum_game_version: "1.37.19",
  release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  total_package_size: String(content.reduce((a, c) => a + c.size, 0)).padStart(20, "0"),
}, null, 2));
console.log("package:", pkg);
