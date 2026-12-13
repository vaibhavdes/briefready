// The gate CI runs: fails if anything is invented or wrongly confirmed, if a
// score drops below its floor, or if the locked test set was edited.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FLOORS: [string, string, string, number][] = [
  ["v3", "off", "dev", 97],
  ["v3", "off", "test", 95],
  ["v3", "replay", "dev", 97],
  ["v3", "replay", "test", 95],
];
let bad = 0;
for (const [engine, ai, split, floor] of FLOORS) {
  try {
    execFileSync(process.execPath, ["--import", "tsx", join(__dirname, "run.ts"), `--engine=${engine}`, `--ai=${ai}`, `--split=${split}`], { stdio: "pipe" });
  } catch (e) {
    console.error(String((e as { stderr?: Buffer }).stderr ?? e));
    bad++;
    continue;
  }
  const name = `${engine}-${ai === "off" ? "rules" : "openai_gpt-oss-120b"}-${split}`;
  const s = JSON.parse(readFileSync(join(__dirname, "results", `${name}.json`), "utf8")).summary;
  const ok = s.overall >= floor && s.invented === 0;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${s.overall}% (floor ${floor}%), invented ${s.invented}`);
  if (!ok) bad++;
}
process.exit(bad ? 1 : 0);
