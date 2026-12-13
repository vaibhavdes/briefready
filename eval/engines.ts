// Adapters that turn each engine's output into the shape the scorer reads.

import type { Case, EvalOutput } from "./score";
import { extractByRules } from "../src/lib/rules";
import { buildReview } from "../src/lib/review";
import { maskContacts } from "../src/lib/text";
import { scanVague } from "../src/lib/vague";
import { detectProjectType } from "../src/lib/checklists";
import type { ProjectType } from "../src/lib/types";
import { reviewThread } from "../src/lib/engine/review";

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

// The new engine. "replay" reads recorded AI answers; "off" is rules only.
const NOW = new Date("2026-12-14T10:00:00+05:30");
const v3: Engine = async (c, o) => {
  const t0 = performance.now();
  const ai = o.ai === "replay" ? undefined : undefined;
  const r = reviewThread({ messages: c.messages, projectType: (c.type as ProjectType | null) ?? null, ai, now: NOW });
  return {
    texts: r.messages.map((m) => m.text),
    items: r.points.map((p) => ({ status: p.status, slot: p.slot, m: p.m, start: p.start, end: p.end, active: !p.replacedBy, quote: p.quote })),
    conflicts: r.conflicts.map((k) => ({ a: k.a, b: k.b })),
    setAside: r.setAside,
    slots: r.slots,
    asksPrice: r.asksPrice,
    notARequest: r.notARequest,
    lang: r.lang,
    ms: Math.round(performance.now() - t0),
  };
};

export const ENGINES: Record<string, Engine> = { r2, v3 };
