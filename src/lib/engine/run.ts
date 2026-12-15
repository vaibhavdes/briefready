// One review request: ask the AI about the newest message only (earlier
// messages' AI points come back from the browser), try the next provider
// when one is busy, and fall back to rules when none answers.

import type { ProjectType } from "../types";
import { AiError, readWithAi, type AiTarget } from "./llm";
import { reviewThread } from "./review";
import { injections, mask } from "./segment";
import type { DraftPoint, ThreadReview } from "./types";

export type RunResult = {
  review: ThreadReview;
  /** AI points per message, for the browser to send back with the next reply. */
  drafts: Record<number, DraftPoint[]>;
  mode: "ai" | "rules";
  model?: string;
  notice?: string;
  ms: number;
};

const NOTICE: Record<AiError["kind"], string> = {
  auth: "The API key was rejected, so this review was done without it. Check the key in AI settings.",
  rate: "The AI is busy right now, so this review was done without it. Try again in a minute.",
  model: "The chosen model didn't answer properly, so this review was done without it. Try another model in AI settings.",
  network: "The AI service didn't answer in time, so this review was done without it.",
  format: "The AI's answer couldn't be read, so this review was done without it. Running it again usually works.",
};

// The same message reviewed again (a repeat click, a sample, a re-run after a refresh) reuses
// the AI's earlier answer instead of spending another request. Kept in server memory.
const cache = new Map<string, { at: number; items: DraftPoint[]; model: string }>();
const CACHE_MS = 60 * 60_000;
function remember(key: string, items: DraftPoint[], model: string) {
  cache.set(key, { at: Date.now(), items, model });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
}

export async function runReview(opts: {
  messages: { role: "request" | "reply"; text: string }[];
  projectType: ProjectType | null;
  drafts: Record<number, DraftPoint[]>;
  targets: AiTarget[];
  now?: Date;
  /** Told about each AI call, for the status page. */
  onAttempt?: (label: string, ok: boolean, ms: number, note: string) => void;
}): Promise<RunResult> {
  const t0 = Date.now();
  const last = opts.messages.length - 1;
  const drafts: Record<number, DraftPoint[]> = {};
  for (let m = 0; m < last; m++) if (opts.drafts[m]) drafts[m] = opts.drafts[m];

  let mode: RunResult["mode"] = "rules";
  let model: string | undefined;
  let notice: string | undefined = opts.targets.length ? undefined : "No AI is set up, so this review was done without it. It still checks every quote, vague word and missing decision.";
  const projectType = opts.projectType;

  // Lines written to steer an AI never reach it.
  const clean = (t: string) => injections(t).reduce((acc, a) => acc.slice(0, a.start) + " ".repeat(a.end - a.start) + acc.slice(a.end), t);
  const text = mask(clean(opts.messages[last].text)).text;
  const earlier = opts.messages.slice(0, last).map((m) => mask(clean(m.text)).text);
  const key = JSON.stringify([projectType, text, earlier]);
  const hit = opts.targets.length ? cache.get(key) : undefined;
  if (hit && Date.now() - hit.at < CACHE_MS) {
    drafts[last] = hit.items;
    mode = "ai";
    model = hit.model;
    notice = undefined;
  }

  for (const target of hit && mode === "ai" ? [] : opts.targets) {
    const ta = Date.now();
    try {
      const r = await readWithAi({
        target,
        // Contact details and signatures are hidden before anything leaves for the AI.
        text,
        earlier,
        projectType: opts.projectType,
        timeoutMs: Math.max(5_000, 40_000 - (Date.now() - t0)),
      });
      drafts[last] = r.items;
      mode = "ai";
      model = `${target.label}, ${target.model}`;
      notice = undefined;
      remember(key, r.items, model);
      opts.onAttempt?.(target.label, true, Date.now() - ta, target.model);
      break;
    } catch (e) {
      const kind = e instanceof AiError ? e.kind : "network";
      opts.onAttempt?.(target.label, false, Date.now() - ta, `${target.model}: ${kind}`);
      notice = NOTICE[kind];
      // A busy or slow service: try the next one. A bad key or model: stop.
      // A busy, unreachable or garbled answer moves on to the next AI; a bad key or model doesn't.
      if (kind !== "rate" && kind !== "network" && kind !== "format") break;
      if (Date.now() - t0 > 35_000) break;
    }
  }

  const review = reviewThread({ messages: opts.messages, projectType, ai: drafts, now: opts.now });
  return { review, drafts, mode, model, notice, ms: Date.now() - t0 };
}
