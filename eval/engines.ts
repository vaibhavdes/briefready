// Adapters that turn each engine's output into the shape the scorer reads.

import type { Case, EvalOutput } from "./score";
import { extractByRules } from "../src/lib/rules";
import { buildReview } from "../src/lib/review";
import { maskContacts } from "../src/lib/text";
import { scanVague } from "../src/lib/vague";
import { detectProjectType } from "../src/lib/checklists";
import type { ProjectType } from "../src/lib/types";
import { reviewThread } from "../src/lib/engine/review";
import { readWithAi } from "../src/lib/engine/llm";
import { mask } from "../src/lib/engine/segment";
import type { DraftPoint } from "../src/lib/engine/types";
import { PROVIDERS } from "../src/lib/providers";
import { checklist } from "../src/lib/checklists";
import { locateQuote } from "../src/lib/text";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

type Opts = { ai: string; model?: string };
type Engine = (c: Case, o: Opts) => Promise<EvalOutput>;

// The Round 2 engine, rules only. It reads the first message and nothing else.
const r2: Engine = async (c) => {
  const t0 = performance.now();
  const { text } = maskContacts(c.messages[0].text);
  const type = (c.type as ProjectType | null) ?? detectProjectType(text).type;
  const review = buildReview({ text, projectType: type, aiItems: [], ruleItems: extractByRules(text), vague: scanVague(text) });
  return {
    texts: [text, ...c.messages.slice(1).map((m) => m.text)],
    items: review.items.map((i) => ({ status: i.status, slot: i.slot, m: 0, start: i.start, end: i.end, active: true, quote: i.quote })),
    conflicts: [],
    setAside: [],
    slots: review.slots,
    asksPrice: false,
    notARequest: false,
    lang: "en",
    ms: Math.round(performance.now() - t0),
  };
};

// The new engine. --ai=off is rules only; --ai=replay uses recorded AI
// answers (eval/recordings), so the score is the same on every run and needs
// no key; --ai=live asks the AI and records its answers.
const NOW = new Date("2026-12-14T10:00:00+05:30");
const REC = join(__dirname, "recordings");
export const missingRecordings: string[] = [];

function loadEnv() {
  if (process.env.GROQ_API_KEY) return;
  try {
    for (const line of readFileSync(join(__dirname, "..", ".env.local"), "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {}
}

async function aiDrafts(c: Case, o: Opts): Promise<Record<number, DraftPoint[]> | undefined> {
  if (o.ai === "off") return undefined;
  const model = o.model ?? "openai/gpt-oss-120b";
  const file = join(REC, model.replace(/[^\w.-]+/g, "_"), `${c.id}.json`);
  if (o.ai === "replay") {
    if (!existsSync(file)) {
      missingRecordings.push(c.id);
      return undefined;
    }
    return JSON.parse(readFileSync(file, "utf8"));
  }
  loadEnv();
  const sarvam = model.startsWith("sarvam");
  const key = sarvam ? process.env.SARVAM_API_KEY : process.env.GROQ_API_KEY;
  if (!key) throw new Error(sarvam ? "SARVAM_API_KEY is not set" : "GROQ_API_KEY is not set");
  const target = { label: sarvam ? "Sarvam" : "Groq", baseUrl: sarvam ? PROVIDERS.sarvam.baseUrl : PROVIDERS.groq.baseUrl, apiKey: key, model };
  const out: Record<number, DraftPoint[]> = {};
  for (const [m, msg] of c.messages.entries()) {
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await readWithAi({ target, text: mask(msg.text).text, earlier: c.messages.slice(0, m).map((x) => mask(x.text).text), projectType: (c.type as ProjectType | null) ?? null, timeoutMs: 60_000 });
        out[m] = r.items;
        break;
      } catch (e) {
        if (attempt >= 4) throw e;
        await new Promise((r) => setTimeout(r, 15_000));
      }
    }
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(out, null, 1));
  return out;
}

const shape = (r: ReturnType<typeof reviewThread>, t0: number): EvalOutput => ({
  texts: r.messages.map((m) => m.text),
  items: r.points.map((p) => ({ status: p.status, slot: p.slot, m: p.m, start: p.start, end: p.end, active: !p.replacedBy, quote: p.quote })),
  conflicts: r.conflicts.map((k) => ({ a: k.a, b: k.b })),
  setAside: r.setAside,
  slots: r.slots,
  asksPrice: r.asksPrice,
  notARequest: r.notARequest,
  lang: r.lang,
  ms: Math.round(performance.now() - t0),
});

const v3: Engine = async (c, o) => {
  const ai = await aiDrafts(c, o);
  const t0 = performance.now();
  return shape(reviewThread({ messages: c.messages, projectType: (c.type as ProjectType | null) ?? null, ai, now: NOW }), t0);
};

// The AI on its own: its own statuses, its own idea of what is covered.
// Quotes are still located (otherwise nothing could be scored at all).
const plain: Engine = async (c, o) => {
  const ai = (await aiDrafts(c, { ...o, ai: o.ai === "off" ? "replay" : o.ai })) ?? {};
  const t0 = performance.now();
  const texts = c.messages.map((m) => mask(m.text).text);
  const type = (c.type as ProjectType | null) ?? "website";
  const items: EvalOutput["items"] = [];
  for (const [m, list] of Object.entries(ai)) {
    for (const d of list) {
      const pos = locateQuote(texts[Number(m)], d.quote ?? "");
      if (pos) items.push({ status: d.status as never, slot: d.slot as never, m: Number(m), ...pos, active: true, quote: texts[Number(m)].slice(pos.start, pos.end) });
    }
  }
  const slots: EvalOutput["slots"] = {};
  for (const s of checklist(type)) {
    const mine = items.filter((i) => i.slot === s.id);
    slots[s.id] = !mine.length ? "missing" : mine.some((i) => i.status === "unclear" || i.status === "optional") ? "unclear" : "confirmed";
  }
  return { texts, items, conflicts: [], setAside: [], slots, asksPrice: false, notARequest: items.length === 0, lang: "en", ms: Math.round(performance.now() - t0) };
};

export const ENGINES: Record<string, Engine> = { r2, v3, plain };
