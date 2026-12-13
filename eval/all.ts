// Runs every engine on both sets and writes eval/results/summary.json, the
// numbers the Accuracy page and the README show.
//   npm run eval:all
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const runs = [
  ["r2", "off", "Round 2 engine, rules only"],
  ["v3", "off", "BriefReady now, rules only"],
  ["v3", "replay", "BriefReady now, with AI"],
  ["plain", "replay", "The AI on its own"],
] as const;
const MODEL = "openai_gpt-oss-120b";
const rows = [];
for (const [engine, ai, label] of runs) {
  for (const split of ["dev", "test"]) {
    execFileSync(process.execPath, ["--import", "tsx", join(__dirname, "run.ts"), `--engine=${engine}`, `--ai=${ai}`, `--split=${split}`], { stdio: "ignore" });
    const name = `${engine}-${ai === "off" && (engine as string) !== "plain" ? "rules" : MODEL}-${split}`;
    const r = JSON.parse(readFileSync(join(__dirname, "results", `${name}.json`), "utf8"));
    rows.push({ label, engine, ai, split, ...r.summary, cases: undefined, labelErrors: undefined });
  }
}
writeFileSync(join(__dirname, "results", "summary.json"), JSON.stringify({ at: new Date().toISOString(), model: "openai/gpt-oss-120b on Groq", rows }, null, 2));
for (const r of rows) console.log(`${r.label.padEnd(30)} ${r.split.padEnd(5)} ${String(r.overall).padStart(5)}%  invented ${r.invented}  unclear precision ${r.unclearPrecision ?? "-"}%`);
