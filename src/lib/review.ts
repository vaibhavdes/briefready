// The Round 2 engine. The app no longer uses it; it is kept so the accuracy
// report can compare the current engine with it (npm run eval -- --engine=r2).

import { checklist, slotDef } from "./checklists";
import { locateQuote, overlaps, sentenceBounds } from "./text";
import type { Analysis, Category, Item, ProjectType, Question, SlotId, SlotState, Unverified, VagueHit } from "./types";

export type DraftItem = {
  status: "confirmed" | "unclear";
  slot: SlotId | null;
  category: Category;
  text: string;
  quote: string;
  reason?: string;
};

export type DraftQuestion = { slot: SlotId | null; text: string; options: string[] };

const GROUP_RANK = { start: 0, price: 1, timeline: 2, later: 3 } as const;
const MAX_QUESTIONS = 7;

let n = 0;
const id = (p: string) => `${p}${++n}`;

/**
 * The part that decides what counts as a fact. AI suggestions and rule
 * matches both come in as drafts; only drafts whose quote is really in the
 * request survive, and the checklist (not the model) decides what's missing.
 */
export function buildReview(opts: {
  text: string;
  projectType: ProjectType;
  aiItems: DraftItem[];
  ruleItems: Item[];
  vague: VagueHit[];
  aiQuestions?: DraftQuestion[];
}): Pick<Analysis, "items" | "unverified" | "slots" | "questions"> {
  const { text, projectType, vague } = opts;
  const slotIds = new Set<SlotId>(checklist(projectType).map((s) => s.id));
  const items: Item[] = [];
  const unverified: Unverified[] = [];

  // 1. Every AI quote has to be found in the request.
  for (const d of opts.aiItems) {
    // No quote means the model is pointing at a gap; the checklist already covers gaps.
    if (!d.quote.trim()) continue;
    const pos = locateQuote(text, d.quote);
    if (!pos) {
      unverified.push({ text: d.text, quote: d.quote });
      continue;
    }
    const slot = d.slot && slotIds.has(d.slot) ? d.slot : null;
    if (items.some((i) => i.start === pos.start && i.end === pos.end && i.slot === slot)) continue;
    items.push({ id: id("a"), ...d, slot, quote: text.slice(pos.start, pos.end), ...pos, source: "ai" });
  }

  // 2. Rule matches fill in anything the model skipped.
  for (const r of opts.ruleItems) {
    const covered = items.some((i) => (i.slot === r.slot || r.slot === null) && overlaps(i, r));
    if (!covered) items.push({ ...r });
  }

  // 3. Vague wording overrides "confirmed".
  for (const item of items) {
    if (item.status !== "confirmed") continue;
    const hit = vague.find((h) => {
      if (h.kind === "optional") {
        const s = sentenceBounds(text, item.start);
        if (h.start < s.start || h.end > s.end + 1) return false;
        // Only the phrase it actually qualifies: "Android first, iOS maybe later"
        // softens iOS, not Android. A comma or semicolon in between breaks the link.
        const gap = h.start >= item.end ? text.slice(item.end, h.start) : text.slice(h.end, item.start);
        const limit = h.start >= item.end ? 30 : 15;
        return gap.length <= limit && !/[,;:]/.test(gap);
      }
      // Same decision, or the point's own summary leans on the vague word
      // ("Simple design", "Zomato-like app").
      return overlaps(h, item) && (h.slot === item.slot || h.slot === null || echoes(item.text, h.term));
    });
    if (hit) {
      item.status = "unclear";
      if (hit.kind === "optional") {
        item.softener = hit.term;
        item.reason = `Softened by "${hit.term}". ${hit.why}`;
      } else {
        item.reason = `"${hit.term}": ${hit.why}`;
      }
    }
  }

  // 4. Vague words nobody has explained yet become their own Unclear items.
  for (const h of vague) {
    if (items.some((i) => i.status === "unclear" && overlaps(i, h))) continue;
    if (h.kind === "optional" && items.some((i) => i.softener === h.term)) continue;
    items.push({
      id: id("v"),
      status: "unclear",
      slot: h.slot,
      category: h.slot === "deadline" ? "date" : h.slot === "budget" ? "budget" : h.slot === "style" ? "style" : "other",
      text: labelFor(h),
      quote: h.term,
      start: h.start,
      end: h.end,
      reason: h.why,
      source: "rules",
    });
  }

  items.sort((a, b) => a.start - b.start);

  const slots = slotStates(projectType, items);

  return { items, unverified, slots, questions: buildQuestions(projectType, items, slots, opts.aiQuestions ?? []) };
}

// Confirmed only if nothing about that slot is still unclear.
export function slotStates(type: ProjectType, items: Item[]): Partial<Record<SlotId, SlotState>> {
  const slots: Partial<Record<SlotId, SlotState>> = {};
  for (const { id: s } of checklist(type)) {
    const forSlot = items.filter((i) => i.slot === s);
    slots[s] = forSlot.length === 0 ? "missing" : forSlot.some((i) => i.status === "unclear") ? "unclear" : "confirmed";
  }
  return slots;
}

function labelFor(h: VagueHit): string {
  switch (h.kind) {
    case "subjective":
      return `Style described as "${h.term}"`;
    case "time":
      return `Timing described as "${h.term}"`;
    case "budget":
      return `Budget described as "${h.term}"`;
    case "open-ended":
      return `Open-ended list ("${h.term}")`;
    case "reference":
      return `Compared to another product: "${h.term}"`;
    case "optional":
      return `Soft wording: "${h.term}"`;
    default:
      return `Vague size or quality: "${h.term}"`;
  }
}

function fill(t: string, quote: string) {
  return t.replace("{quote}", `"${quote}"`);
}

export function buildQuestions(
  type: ProjectType,
  items: Item[],
  slots: Partial<Record<SlotId, SlotState>>,
  aiQuestions: DraftQuestion[],
): Question[] {
  const out: Question[] = [];
  for (const def of checklist(type)) {
    const state = slots[def.id];
    if (state === "confirmed") continue;
    const ai = aiQuestions.find((q) => q.slot === def.id && q.text.trim().length > 8 && q.text.length < 240);
    if (state === "unclear") {
      const u = items.find((i) => i.slot === def.id && i.status === "unclear")!;
      const soft = u.softener && def.id !== "deadline";
      out.push({
        id: id("q"),
        slot: def.id,
        text:
          ai?.text ??
          (soft
            ? `You mentioned "${u.quote}" with "${u.softener}". Is that part of this job, or something for a later phase?`
            : fill(def.clarify.text, u.quote)),
        options: ai?.options?.length ? ai.options.slice(0, 4) : soft ? ["Part of this job", "A later phase"] : def.clarify.options,
        group: def.group,
      });
    } else {
      out.push({
        id: id("q"),
        slot: def.id,
        text: ai?.text ?? def.ask.text,
        options: ai?.options?.length ? ai.options.slice(0, 4) : def.ask.options,
        group: def.group,
      });
    }
  }
  // Unclear points not tied to a checklist slot (soft wording, conflicts) still need an answer.
  for (const u of items.filter((i) => i.status === "unclear" && i.slot === null)) {
    out.push({
      id: id("q"),
      slot: null,
      text:
        u.category === "conflict"
          ? `${u.reason ?? "These two points don't fit together."} Which one should I go with?`
          : `You wrote "${u.quote}". Is that part a must-have, or something we can leave for later?`,
      options: u.category === "conflict" ? [] : ["Must-have", "Nice to have", "Leave it out for now"],
      group: "start",
    });
  }
  // Unclear before missing within the same group: the client already raised those.
  return out
    .map((q, i) => ({ q, i }))
    .sort(
      (a, b) =>
        GROUP_RANK[a.q.group] - GROUP_RANK[b.q.group] ||
        Number(slots[b.q.slot as SlotId] === "unclear") - Number(slots[a.q.slot as SlotId] === "unclear") ||
        a.i - b.i,
    )
    .map(({ q }) => q);
}

export function readiness(type: ProjectType, slots: Partial<Record<SlotId, SlotState>>) {
  const all = checklist(type);
  return { settled: all.filter((s) => slots[s.id] === "confirmed").length, total: all.length };
}

export { MAX_QUESTIONS, slotDef };

function echoes(summary: string, term: string) {
  const words = summary.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return term
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some((w) => w.length >= 4 && w !== "like" && words.includes(w));
}
