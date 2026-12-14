// Applies the freelancer's own corrections ("this is clear enough", "remove")
// to a review, then works out slot states and questions again. Pure, so the
// browser runs it on every click without another server call.

import { checklist } from "../checklists";
import type { ProjectType, SlotId } from "../types";
import { buildThreadQuestions } from "./questions";
import type { Conflict, Lang, Point, Status, ThreadQuestion, ThreadReview } from "./types";

export type Override = Status | "removed";
export type Overrides = Record<string, Override>;

/** Stable across re-runs: the same words in the same message. */
export const pointKey = (p: Pick<Point, "m" | "start" | "end">) => `${p.m}:${p.start}:${p.end}`;

export function slotStates(type: ProjectType, points: Point[], conflicts: Conflict[]): ThreadReview["slots"] {
  const out: ThreadReview["slots"] = {};
  const active = points.filter((p) => !p.replacedBy);
  for (const { id } of checklist(type)) {
    const mine = active.filter((p) => p.slot === id);
    out[id] =
      mine.length === 0
        ? "missing"
        : mine.some((p) => p.status === "unclear" || p.status === "optional") || conflicts.some((c) => c.slot === id)
          ? "unclear"
          : "confirmed";
  }
  return out;
}

export type Final = ThreadReview & { questions: ThreadQuestion[] };

export function finalise(r: ThreadReview, overrides: Overrides = {}, opts: { projectType?: ProjectType; lang?: Lang; dismissed?: string[] } = {}): Final {
  const projectType = opts.projectType ?? r.projectType;
  const points = r.points
    .filter((p) => overrides[pointKey(p)] !== "removed")
    .map((p) => {
      const o = overrides[pointKey(p)];
      return o && o !== "removed" ? { ...p, status: o, reason: o === "confirmed" ? undefined : p.reason } : p;
    });
  const conflicts = r.conflicts.filter((c) => !(opts.dismissed ?? []).includes(`${c.a.m}:${c.a.start}:${c.b.m}:${c.b.start}`));
  const slots = slotStates(projectType, points, conflicts);
  const lang = opts.lang ?? r.lang;
  const questions = buildThreadQuestions({ points, conflicts, slots, projectType, asksPrice: r.asksPrice, messages: r.messages }, lang);
  return { ...r, projectType, points, conflicts, slots, questions };
}

export const conflictKey = (c: Conflict) => `${c.a.m}:${c.a.start}:${c.b.m}:${c.b.start}`;

export function readiness(type: ProjectType, slots: ThreadReview["slots"]) {
  const all = checklist(type);
  return { settled: all.filter((s) => slots[s.id as SlotId] === "confirmed").length, total: all.length };
}

/** What a new message changed, decision by decision. */
export function changes(before: Final, after: Final) {
  const defs = checklist(after.projectType);
  const settled: { slot: SlotId; label: string; value: string }[] = [];
  const changed: { slot: SlotId; label: string; from: string; to: string }[] = [];
  const reopened: { slot: SlotId; label: string }[] = [];
  const valueOf = (f: Final, s: SlotId) => {
    const mine = f.points.filter((p) => !p.replacedBy && p.slot === s);
    const yes = mine.filter((p) => p.status === "confirmed").map((p) => p.quote);
    return (yes.length ? yes : mine.filter((p) => p.status === "excluded").map((p) => p.quote)).join(", ");
  };
  for (const d of defs) {
    const a = before.slots[d.id];
    const b = after.slots[d.id];
    const va = valueOf(before, d.id);
    const vb = valueOf(after, d.id);
    if (a !== "confirmed" && b === "confirmed") settled.push({ slot: d.id, label: d.label, value: vb });
    else if (a === "confirmed" && b === "confirmed" && va !== vb && va && vb) changed.push({ slot: d.id, label: d.label, from: va, to: vb });
    else if (a === "confirmed" && b !== "confirmed") reopened.push({ slot: d.id, label: d.label });
  }
  const dropped = after.points.filter((p) => p.status === "excluded" && !before.points.some((x) => x.m === p.m && x.start === p.start));
  return { settled, changed, reopened, dropped };
}
