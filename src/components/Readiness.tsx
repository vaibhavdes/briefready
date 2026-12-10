"use client";

import { checklist } from "@/lib/checklists";
import type { ProjectType, SlotId, SlotState } from "@/lib/types";

const CLASS: Record<SlotState, string> = { confirmed: "state-settled", unclear: "state-unclear", missing: "state-missing" };
const WORD: Record<SlotState, string> = { confirmed: "Settled", unclear: "Unclear", missing: "Missing" };

export function Swatch({ state }: { state: SlotState }) {
  return <span aria-hidden className={`inline-block h-3 w-3 shrink-0 rounded-[3px] ${CLASS[state]}`} />;
}

export default function DecisionBoard({
  type,
  slots,
  selected,
  onSelect,
  runId,
}: {
  type: ProjectType;
  slots: Partial<Record<SlotId, SlotState>>;
  selected: SlotId | null;
  onSelect: (s: SlotId | null) => void;
  runId: string;
}) {
  const defs = checklist(type);
  const settled = defs.filter((d) => slots[d.id] === "confirmed").length;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p>
          <span className="font-semibold">
            {settled} of {defs.length}
          </span>{" "}
          decisions settled
        </p>
        <div className="flex gap-3 text-xs text-muted">
          {(["confirmed", "unclear", "missing"] as const).map((s) => (
            <span key={s} className="flex items-center gap-1">
              <Swatch state={s} /> {WORD[s]}
            </span>
          ))}
        </div>
      </div>
      <div key={runId} className="mt-3 grid grid-cols-3 gap-[3px] sm:grid-cols-4">
        {defs.map((d, i) => {
          const state = slots[d.id] ?? "missing";
          const on = selected === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => onSelect(on ? null : d.id)}
              aria-pressed={on}
              aria-label={`${d.label}: ${WORD[state]}`}
              style={{ animationDelay: `${i * 45}ms` }}
              className={`cell-in flex min-h-[3.6rem] flex-col justify-between rounded-[5px] px-2 py-1.5 text-left text-[12.5px] leading-tight ${CLASS[state]} ${
                on ? "ring-2 ring-ink ring-offset-2 ring-offset-mist" : "hover:brightness-95"
              }`}
            >
              <span className="font-medium">{d.label}</span>
              <span className="opacity-80">{WORD[state]}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">Click a decision to see the evidence for it.</p>
    </div>
  );
}
