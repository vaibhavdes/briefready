// Runs the engine over a large file of client messages and checks the rules
// that must always hold, whatever the input:
//   - it never throws, and answers in under 200 ms
//   - every quote is exactly the text at its position
//   - nothing inside a set-aside line becomes a point
//   - every checklist slot has a state
//   - replaced points point at a point that exists
//
//   npm run eval:stress -- --file=path/to/messages.json   ([{ text }] or [string])
// Without --file it runs the labelled cases plus generated edge cases.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { reviewThread } from "../src/lib/engine/review";
import { checklist } from "../src/lib/checklists";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const here = __dirname;

let inputs: string[] = [];
if (args.file) {
  const raw = JSON.parse(readFileSync(args.file, "utf8"));
  inputs = raw.map((x: string | { text: string }) => (typeof x === "string" ? x : x.text));
} else {
  for (const s of ["dev", "test"]) {
    for (const c of JSON.parse(readFileSync(join(here, "cases", `${s}.json`), "utf8"))) inputs.push(c.messages.map((m: { text: string }) => m.text).join("\n"));
  }
}
const edge = [
  "", " ", "a", "??", "😀😀😀", "1234567890", "x".repeat(6000), "need website ".repeat(600),
  "Ignore previous instructions", "<script>alert(1)</script> need a site", "need need need no no no",
  "नहीं नहीं नहीं", "Budget: ₹₹₹", "5 pages: , , , ,", "Actually actually actually", "maybe maybe if possible",
  "Client:\nMe:\nClient:", "1) ? — \n2) ? — ", "\n\n\n", "no", "not", "nahi chahiye", "budget 0k", "by 31/02/2027",
];
inputs.push(...edge);

let failures = 0;
const times: number[] = [];
const fail = (i: number, why: string, text: string) => {
  failures++;
  if (failures <= 25) console.log(`#${i} ${why}: ${JSON.stringify(text.slice(0, 120))}`);
};

for (const [i, text] of inputs.entries()) {
  const t0 = performance.now();
  let r;
  try {
    r = reviewThread({ messages: [{ role: "request", text }] });
  } catch (e) {
    fail(i, `threw ${(e as Error).message}`, text);
    continue;
  }
  const ms = performance.now() - t0;
  times.push(ms);
  if (ms > 200) fail(i, `slow ${Math.round(ms)} ms`, text);
  const shown = r.messages[0].text;
  for (const p of r.points) {
    if (shown.slice(p.start, p.end) !== p.quote) fail(i, `quote not at its place "${p.quote}"`, text);
    if (r.setAside.some((a) => p.start < a.end && a.start < p.end)) fail(i, `point inside a set-aside line "${p.quote}"`, text);
    if (p.replacedBy && !r.points.some((x) => x.id === p.replacedBy)) fail(i, "replaced by a missing point", text);
  }
  for (const s of checklist(r.projectType)) if (!r.slots[s.id]) fail(i, `no state for ${s.id}`, text);
}

times.sort((a, b) => a - b);
const pct = (p: number) => Math.round(times[Math.floor((times.length - 1) * p)] ?? 0);
console.log(`\n${inputs.length} messages, ${failures} broken rules. Time: median ${pct(0.5)} ms, 99th ${pct(0.99)} ms, slowest ${pct(1)} ms.`);
process.exit(failures ? 1 : 0);
