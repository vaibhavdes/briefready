// Runs the labelled cases through an engine and prints the scores.
//
//   npm run eval                     new engine, recorded AI answers (no key needed)
//   npm run eval -- --ai=off         new engine, rules only
//   npm run eval -- --engine=r2      the Round 2 engine (rules only), for comparison
//   npm run eval -- --split=test     the locked test set
//   npm run eval:live                new engine, live AI; records answers for later replays
//   npm run eval:live -- --only=d04  record just some cases
//
// Results are written to eval/results/<engine>-<ai>-<split>.json; the app's
// Accuracy page reads those files, so no number is typed by hand.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scoreCase, summarise, type Case, type EvalOutput } from "./score";
import { ENGINES, missingRecordings } from "./engines";

const here = __dirname;
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
);
const split = args.split ?? "dev";
const engine = args.engine ?? "v3";
const ai = args.ai ?? "replay";
const verbose = args.verbose === "true";

const file = join(here, "cases", `${split}.json`);
const raw = readFileSync(file, "utf8");
if (split === "test") {
  const lock = readFileSync(join(here, "LOCK"), "utf8").trim();
  const hash = createHash("sha256").update(raw).digest("hex");
  if (lock !== hash) {
    console.error(`The test set changed since it was locked (LOCK ${lock.slice(0, 12)}, now ${hash.slice(0, 12)}).`);
    process.exit(1);
  }
}
// --only=d04,d06 runs (or records) just those cases and writes no results file.
const only = args.only ? new Set(String(args.only).split(",")) : null;
const cases: Case[] = (JSON.parse(raw) as Case[]).filter((c) => !only || only.has(c.id));
const run = ENGINES[engine];
if (!run) throw new Error(`Unknown engine "${engine}". Try: ${Object.keys(ENGINES).join(", ")}`);

async function main() {
const scores = [];
for (const c of cases) {
  const out: EvalOutput = await run(c, { ai, model: args.model });
  const s = scoreCase(c, out);
  scores.push(s);
  const failed = s.checks.filter((x) => !x.ok);
  if (verbose || failed.length || s.invented.length) {
    const ok = s.checks.length - failed.length;
    console.log(`${c.id} ${ok}/${s.checks.length}${s.invented.length ? `  INVENTED ${s.invented.length}` : ""}`);
    if (verbose) for (const f of failed) console.log(`   ✗ ${f.kind}: ${f.label}`);
    if (verbose) for (const i of s.invented) console.log(`   ! ${i}`);
  }
}

const summary = summarise(scores);
if (ai === "replay" && missingRecordings.length) {
  console.error(`\nNo recorded AI answers for ${missingRecordings.length} of ${cases.length} cases (${missingRecordings.join(", ")}). Those ran rules only. Record them with --ai=live.`);
  if (missingRecordings.length === cases.length) process.exit(1);
}
if (only) {
  console.log(`Ran ${cases.length} case(s) only; no results file written.`);
  process.exit(0);
}
const name = `${engine}-${ai === "off" && engine !== "plain" ? "rules" : (args.model ?? "openai/gpt-oss-120b").replace(/[^\w.-]+/g, "_")}-${split}`;
mkdirSync(join(here, "results"), { recursive: true });
writeFileSync(
  join(here, "results", `${name}.json`),
  JSON.stringify({ name, engine, ai, split, model: args.model ?? null, at: new Date().toISOString(), summary, cases: scores }, null, 2),
);

console.log(`\n${name}: ${summary.overall}% of ${summary.checks} checks over ${summary.cases} cases`);
for (const [k, v] of Object.entries(summary.byKind)) console.log(`  ${k.padEnd(12)} ${String(v.pct).padStart(5)}%  (${v.n})`);
console.log(`  unclear precision ${summary.unclearPrecision}%`);
console.log(`  invented / wrongly confirmed: ${summary.invented}`);
console.log(`  time: average ${summary.msAverage} ms, slowest ${summary.msSlowest} ms`);
console.log("  slices: " + Object.entries(summary.bySlice).map(([k, v]) => `${k} ${v.pct}%`).join(" · "));
if (summary.labelErrors.length) console.log("\nLabel problems:\n  " + summary.labelErrors.join("\n  "));
}

main();
