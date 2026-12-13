// Scores one engine output against one labelled case. Labels are written as
// quotes from the messages; each quote is found in the text and compared by
// position, so wording in summaries never affects the score.

import type { SlotId } from "../src/lib/types";

export type Span = { m: number; start: number; end: number };
export type OutItem = {
  status: "confirmed" | "unclear" | "excluded" | "optional";
  slot: SlotId | null;
  m: number;
  start: number;
  end: number;
  active: boolean;
  quote: string;
};
export type EvalOutput = {
  texts: string[];
  items: OutItem[];
  conflicts: { a: Span; b: Span }[];
  setAside: Span[];
  slots: Partial<Record<SlotId, "confirmed" | "unclear" | "missing">>;
  asksPrice: boolean;
  notARequest: boolean;
  lang: "en" | "hinglish" | "hi";
  ms: number;
};

type Alt = string | string[];
export type Case = {
  id: string;
  slices: string[];
  lang: "en" | "hinglish" | "hi";
  type: string | null;
  messages: { role: "request" | "reply"; text: string }[];
  expect: {
    confirmed?: string[];
    unclear?: string[];
    excluded?: string[];
    optional?: string[];
    superseded?: string[];
    setAside?: string[];
    notExcluded?: string[];
    notDeadline?: string[];
    hidden?: string[];
    conflicts?: [Alt, Alt][];
    changed?: [string, string][];
    missing?: SlotId[];
    ignore?: SlotId[];
    open?: SlotId[];
    closed?: SlotId[];
    asksPrice?: boolean;
    notARequest?: boolean;
  };
};

export type Check = { kind: string; label: string; ok: boolean };
export type CaseScore = {
  id: string;
  slices: string[];
  checks: Check[];
  invented: string[];
  unclearTp: number;
  unclearAll: number;
  labelErrors: string[];
  ms: number;
};

const SLOTS: SlotId[] = ["goal", "deliverable", "scope", "features", "content", "budget", "platform", "deadline", "style", "audience", "revisions", "acceptance"];

function find(texts: string[], quote: string): Span | null {
  const q = quote.toLowerCase();
  for (let m = texts.length - 1; m >= 0; m--) {
    const i = texts[m].toLowerCase().indexOf(q);
    if (i !== -1) return { m, start: i, end: i + quote.length };
  }
  return null;
}

const overlap = (a: Span, b: Span) => a.m === b.m && a.start < b.end && b.start < a.end;

export function scoreCase(c: Case, out: EvalOutput): CaseScore {
  const e = c.expect;
  const checks: Check[] = [];
  const labelErrors: string[] = [];
  const invented: string[] = [];
  const active = out.items.filter((i) => i.active);
  const inactive = out.items.filter((i) => !i.active);

  const spanOf = (q: string) => {
    const s = find(out.texts, q);
    if (!s) labelErrors.push(`"${q}" not found in the shown text`);
    return s;
  };
  const anyOf = (alt: Alt) => (Array.isArray(alt) ? alt : [alt]).map(spanOf).filter((s): s is Span => !!s);

  const statusCheck = (kind: OutItem["status"], list?: string[]) => {
    for (const q of list ?? []) {
      const s = spanOf(q);
      if (!s) continue;
      checks.push({ kind, label: q, ok: active.some((i) => i.status === kind && overlap(i, s)) });
    }
  };
  statusCheck("confirmed", e.confirmed);
  statusCheck("unclear", e.unclear);
  statusCheck("excluded", e.excluded);
  statusCheck("optional", e.optional);

  for (const q of e.superseded ?? []) {
    const s = spanOf(q);
    if (!s) continue;
    const ok = inactive.some((i) => overlap(i, s)) && !active.some((i) => i.status === "confirmed" && overlap(i, s));
    checks.push({ kind: "superseded", label: q, ok });
  }
  for (const q of e.setAside ?? []) {
    const s = spanOf(q);
    if (!s) continue;
    const ok = out.setAside.some((x) => overlap(x, s)) && !active.some((i) => overlap(i, s));
    checks.push({ kind: "setAside", label: q, ok });
  }
  for (const q of e.notExcluded ?? []) {
    const s = spanOf(q);
    if (!s) continue;
    checks.push({ kind: "notExcluded", label: q, ok: !active.some((i) => i.status === "excluded" && overlap(i, s)) });
  }
  for (const q of e.notDeadline ?? []) {
    const s = spanOf(q);
    if (!s) continue;
    checks.push({ kind: "notDeadline", label: q, ok: !active.some((i) => i.slot === "deadline" && overlap(i, s)) });
  }
  for (const q of e.hidden ?? []) {
    checks.push({ kind: "hidden", label: q, ok: !out.texts.some((t) => t.includes(q)) });
  }
  for (const [a, b] of e.conflicts ?? []) {
    const as = anyOf(a);
    const bs = anyOf(b);
    const ok = out.conflicts.some(
      (k) => (as.some((s) => overlap(k.a, s)) && bs.some((s) => overlap(k.b, s))) || (as.some((s) => overlap(k.b, s)) && bs.some((s) => overlap(k.a, s))),
    );
    checks.push({ kind: "conflict", label: `${JSON.stringify(a)} vs ${JSON.stringify(b)}`, ok });
  }
  for (const [oldQ, newQ] of e.changed ?? []) {
    // The old point must be replaced: either an inactive item or an excluded/confirmed newer point sits on the new words.
    const o = find(out.texts.slice(0, 1), oldQ);
    const n = spanOf(newQ);
    if (!o) labelErrors.push(`"${oldQ}" not found in the first message`);
    if (!o || !n) continue;
    const ok = inactive.some((i) => overlap(i, o)) && active.some((i) => overlap(i, n));
    checks.push({ kind: "changed", label: `${oldQ} → ${newQ}`, ok });
  }

  const ignore = new Set(e.ignore ?? []);
  if (e.missing) {
    for (const s of SLOTS) {
      if (ignore.has(s) || s === "deliverable") continue;
      const want = e.missing.includes(s);
      const got = out.slots[s] === "missing";
      checks.push({ kind: "missing", label: `${s}: ${want ? "missing" : "stated"}`, ok: want === got });
    }
  }
  for (const s of e.open ?? []) checks.push({ kind: "open", label: s, ok: out.slots[s] !== "confirmed" });
  for (const s of e.closed ?? []) checks.push({ kind: "closed", label: s, ok: out.slots[s] === "confirmed" });
  if (e.asksPrice) checks.push({ kind: "asksPrice", label: "client asked for a price", ok: out.asksPrice });
  if (e.notARequest) {
    checks.push({ kind: "notARequest", label: "said it isn't a request", ok: out.notARequest && !active.some((i) => i.status === "confirmed") });
  }

  // Invented or wrongly confirmed: a confirmed point on words the labels say are
  // excluded, replaced, set aside or a wish, or a quote that isn't in the text.
  const notFacts = [...(e.excluded ?? []), ...(e.superseded ?? []), ...(e.setAside ?? []), ...(e.optional ?? [])]
    .map((q) => find(out.texts, q))
    .filter((s): s is Span => !!s);
  for (const i of active.filter((x) => x.status === "confirmed")) {
    const text = out.texts[i.m] ?? "";
    if (text.slice(i.start, i.end).toLowerCase() !== i.quote.toLowerCase()) invented.push(`quote not at its place: "${i.quote}"`);
    else if (notFacts.some((s) => overlap(i, s))) invented.push(`confirmed but should not be: "${i.quote}"`);
  }

  // Unclear precision: only for cases whose unclear labels are complete.
  let unclearTp = 0;
  let unclearAll = 0;
  if (e.unclear) {
    const good = [...(e.unclear ?? []), ...(e.optional ?? [])]
      .map((q) => find(out.texts, q))
      .filter((s): s is Span => !!s);
    for (const i of active.filter((x) => x.status === "unclear")) {
      unclearAll++;
      if (good.some((s) => overlap(i, s))) unclearTp++;
    }
  }

  return { id: c.id, slices: c.slices, checks, invented, unclearTp, unclearAll, labelErrors, ms: out.ms };
}

export function summarise(scores: CaseScore[]) {
  const all = scores.flatMap((s) => s.checks);
  const pct = (xs: Check[]) => (xs.length ? Math.round((1000 * xs.filter((x) => x.ok).length) / xs.length) / 10 : null);
  const byKind: Record<string, { pct: number | null; n: number }> = {};
  for (const k of [...new Set(all.map((c) => c.kind))]) {
    const xs = all.filter((c) => c.kind === k);
    byKind[k] = { pct: pct(xs), n: xs.length };
  }
  const bySlice: Record<string, { pct: number | null; n: number }> = {};
  for (const sl of [...new Set(scores.flatMap((s) => s.slices))]) {
    const xs = scores.filter((s) => s.slices.includes(sl)).flatMap((s) => s.checks);
    bySlice[sl] = { pct: pct(xs), n: xs.length };
  }
  const uTp = scores.reduce((a, s) => a + s.unclearTp, 0);
  const uAll = scores.reduce((a, s) => a + s.unclearAll, 0);
  const ms = scores.map((s) => s.ms).sort((a, b) => a - b);
  return {
    cases: scores.length,
    checks: all.length,
    overall: pct(all),
    byKind,
    bySlice,
    unclearPrecision: uAll ? Math.round((1000 * uTp) / uAll) / 10 : null,
    invented: scores.reduce((a, s) => a + s.invented.length, 0),
    msAverage: ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : 0,
    msSlowest: ms.at(-1) ?? 0,
    labelErrors: scores.flatMap((s) => s.labelErrors.map((e) => `${s.id}: ${e}`)),
  };
}
