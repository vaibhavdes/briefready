// Runs every engine on both sets and writes eval/results/summary.json, the
// numbers the Accuracy page and the README show.
//   npm run eval:all
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const runs = [
  ["r2", "off", "", "Round 2 engine, rules only"],
  ["v3", "off", "", "BriefReady now, rules only"],
  ["v3", "replay", "sarvam-105b", "BriefReady now, with Sarvam"],
  ["v3", "replay", "openai/gpt-oss-120b", "BriefReady now, with Groq"],
  ["plain", "replay", "sarvam-105b", "Sarvam on its own"],
  ["plain", "replay", "openai/gpt-oss-120b", "Groq on its own"],
] as const;
const rows = [];
for (const [engine, ai, model, label] of runs) {
  for (const split of ["dev", "test"]) {
    const args = ["--import", "tsx", join(__dirname, "run.ts"), `--engine=${engine}`, `--ai=${ai}`, `--split=${split}`, ...(model ? [`--model=${model}`] : [])];
    execFileSync(process.execPath, args, { stdio: "ignore" });
    const name = `${engine}-${model ? model.replace(/[^a-z0-9.-]+/gi, "_") : "rules"}-${split}`;
    const r = JSON.parse(readFileSync(join(__dirname, "results", `${name}.json`), "utf8"));
    rows.push({ label, engine, ai, model, split, ...r.summary, cases: undefined, labelErrors: undefined });
  }
}
let latency = null;
try {
  latency = JSON.parse(readFileSync(join(__dirname, "results", "latency.json"), "utf8"));
} catch {}
writeFileSync(join(__dirname, "results", "summary.json"), JSON.stringify({ at: new Date().toISOString(), rows, latency }, null, 2));
for (const r of rows) console.log(`${r.label.padEnd(32)} ${r.split.padEnd(5)} ${String(r.overall).padStart(5)}%  invented ${r.invented}  unclear precision ${r.unclearPrecision ?? "-"}%`);
