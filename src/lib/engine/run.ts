// One review request: ask the AI about the newest message only (earlier
// messages' AI points come back from the browser), try the next provider
// when one is busy, and fall back to rules when none answers.

import type { ProjectType } from "../types";
import { AiError, readWithAi, type AiTarget } from "./llm";
import { reviewThread } from "./review";
import { mask } from "./segment";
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
  auth: "The API key was rejected, so this review used rules only. Check the key in AI settings.",
  rate: "The AI is busy right now, so this review used rules only. Try again in a minute, or add your own free key in AI settings.",
  model: "The chosen model didn't answer properly, so this review used rules only. Try another model in AI settings.",
  network: "The AI service didn't answer in time, so this review used rules only.",
  format: "The AI's answer couldn't be read, so this review used rules only. Running it again usually works.",
};

export async function runReview(opts: {
  messages: { role: "request" | "reply"; text: string }[];
  projectType: ProjectType | null;
  drafts: Record<number, DraftPoint[]>;
  targets: AiTarget[];
  now?: Date;
}): Promise<RunResult> {
  const t0 = Date.now();
  const last = opts.messages.length - 1;
  const drafts: Record<number, DraftPoint[]> = {};
  for (let m = 0; m < last; m++) if (opts.drafts[m]) drafts[m] = opts.drafts[m];

  let mode: RunResult["mode"] = "rules";
  let model: string | undefined;
  let notice: string | undefined = opts.targets.length ? undefined : "No AI is set up, so this review used rules only. It still checks every quote, vague word and missing decision.";
  const projectType = opts.projectType;

  for (const target of opts.targets) {
    try {
      const r = await readWithAi({
        target,
        // Contact details and signatures are hidden before anything leaves for the AI.
        text: mask(opts.messages[last].text).text,
        earlier: opts.messages.slice(0, last).map((m) => mask(m.text).text),
        projectType: opts.projectType,
        timeoutMs: Math.max(5_000, 40_000 - (Date.now() - t0)),
      });
      drafts[last] = r.items;
      mode = "ai";
      model = `${target.label}, ${target.model}`;
      notice = undefined;
      break;
    } catch (e) {
      const kind = e instanceof AiError ? e.kind : "network";
      notice = NOTICE[kind];
      // A busy or slow service: try the next one. A bad key or model: stop.
      if (kind !== "rate" && kind !== "network") break;
      if (Date.now() - t0 > 35_000) break;
    }
  }

  const review = reviewThread({ messages: opts.messages, projectType, ai: drafts, now: opts.now });
  return { review, drafts, mode, model, notice, ms: Date.now() - t0 };
}
