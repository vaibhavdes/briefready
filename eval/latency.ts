// Times each shared AI on the first message of all 50 cases, one request every
// ~1.5 s per provider, and writes eval/results/latency.json. Needs the keys.
//   npm run eval:latency
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AiError, readWithAi } from "../src/lib/engine/llm";
import { PROVIDERS } from "../src/lib/providers";

for (const l of (() => {
  try {
    return readFileSync(join(__dirname, "..", ".env.local"), "utf8").split("\n");
  } catch {
    return [];
  }
})()) {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^"|"$/g, "");
}

const TARGETS = [
  { label: "Sarvam", baseUrl: PROVIDERS.sarvam.baseUrl, apiKey: process.env.SARVAM_API_KEY ?? "", model: "sarvam-105b" },
  { label: "Groq", baseUrl: PROVIDERS.groq.baseUrl, apiKey: process.env.GROQ_API_KEY ?? "", model: "openai/gpt-oss-120b" },
].filter((t) => t.apiKey);

const cases = ["dev", "test"].flatMap((s) => JSON.parse(readFileSync(join(__dirname, "cases", `${s}.json`), "utf8")) as { id: string; messages: { text: string }[] }[]);
const at = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] ?? null;

async function main() {
  if (!TARGETS.length) throw new Error("Set SARVAM_API_KEY or GROQ_API_KEY in .env.local");
  const res = TARGETS.map((t) => ({ label: t.label, model: t.model, ms: [] as number[], failed: {} as Record<string, number> }));
  for (const c of cases) {
    for (const [i, t] of TARGETS.entries()) {
      const start = Date.now();
      try {
        await readWithAi({ target: t, text: c.messages[0].text, earlier: [], projectType: null, timeoutMs: 30_000 });
        res[i].ms.push(Date.now() - start);
      } catch (e) {
        const k = e instanceof AiError ? e.kind : "network";
        res[i].failed[k] = (res[i].failed[k] ?? 0) + 1;
      }
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  const out = {
    at: new Date().toISOString(),
    requests: cases.length,
    providers: res.map((r) => ({ label: r.label, model: r.model, ok: r.ms.length, failed: r.failed, medianMs: at(r.ms, 0.5), p90Ms: at(r.ms, 0.9), maxMs: r.ms.length ? Math.max(...r.ms) : null })),
  };
  writeFileSync(join(__dirname, "results", "latency.json"), JSON.stringify(out, null, 2));
  for (const p of out.providers) console.log(`${p.label.padEnd(7)} ok ${p.ok}/${out.requests}  median ${p.medianMs} ms  p90 ${p.p90Ms} ms  max ${p.maxMs} ms  failed ${JSON.stringify(p.failed)}`);
}
main();
