// Position maps and white templates for the FSLTL types measured by
// scripts/bizref.mjs: once per type, before build-fsltl.mjs. Uses the GPU, so
// only with the sim closed.
//
//   node scripts/onboard-fsltl.mjs fsltl-208b [fsltl-da62 ...]
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../designs/common.mjs";

const BLENDER = "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe";
const p = (...a) => join(ROOT, ...a).replaceAll("\\", "/");
if (/FlightSimulator/i.test(execFileSync("tasklist").toString("latin1"))) throw new Error("MSFS is running: close it first");
// parts: glTF folders under work/; keys: textures to map; skip: gear and
// propeller parts, which keep the template.
const TYPES = {
  "fsltl-208b": { parts: ["fsltl-208b", "fsltl-208b-lod"], keys: "airframe_(body|wing|x6)_albd", template: true },
  "fsltl-da62": { parts: ["fsltl-da62", "fsltl-da62-lod"], keys: "airframe_(body|wing|lod6)_albd", template: true },
  "fsltl-b738": { parts: ["fsltl-b738"], keys: "^faib_737_800_t$", skip: "^(eng_blade|node(2[2-9]|3[0-5]|6[0-5])_)" },
  "fsltl-at76": { parts: ["fsltl-at76"], keys: "^osp_atr_72_500_t$", skip: "^node(1[02457]|2[679]|3[1-3]|4[013567])_" },
};
const blender = (script, a) => {
  const out = execFileSync(BLENDER, ["-b", "--factory-startup", "--python", p("blender", script), "--", ...a], { maxBuffer: 1 << 26 }).toString();
  if (/Traceback|Error:/.test(out)) throw new Error(script + " failed:\n" + out.slice(-3000));
  console.log(out.split("\n").filter((l) => /^(POSMAP|SAVED|TEMPLATE|  skip)/.test(l)).join("\n"));
};
for (const type of process.argv.slice(2)) {
  const T = TYPES[type];
  if (T.template) blender("biz_template.py", [p("work/tex-" + type), p("work/tpl-" + type)]);
  for (const part of T.parts) blender("posmap.py", [p("work", part), p("work/ref", type + ".json"), p("work/posmap", type + "-4k"), "4096", T.keys, "", T.skip || ""]);
  console.log("ready", type, readdirSync(p("work/posmap", type + "-4k")).join(" "));
}
