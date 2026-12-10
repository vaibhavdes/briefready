"use client";

import { useEffect, useRef } from "react";
import { plain } from "@/lib/brief";
import { checklist } from "@/lib/checklists";
import type { Analysis, Item, SlotId } from "@/lib/types";
import { Swatch } from "./Readiness";

const CATEGORY: Record<Item["category"], string> = {
  deliverable: "Deliverable",
  feature: "Feature",
  constraint: "Constraint",
  date: "Date",
  responsibility: "Who does what",
  budget: "Budget",
  style: "Style",
  conflict: "Contradiction",
  other: "Wording",
};

export default function Review({
  analysis,
  activeId,
  slotFilter,
  onClearFilter,
  onPick,
  onStatus,
  onRemove,
}: {
  analysis: Analysis;
  activeId: string | null;
  slotFilter: SlotId | null;
  onClearFilter: () => void;
  onPick: (id: string) => void;
  onStatus: (id: string, status: Item["status"]) => void;
  onRemove: (id: string) => void;
}) {
  const defs = checklist(analysis.projectType);
  const inFilter = (i: Item) => !slotFilter || i.slot === slotFilter;
  const confirmed = analysis.items.filter((i) => i.status === "confirmed" && inFilter(i));
  const unclear = analysis.items.filter((i) => i.status === "unclear" && inFilter(i));
  const missing = defs.filter((d) => analysis.slots[d.id] === "missing" && (!slotFilter || d.id === slotFilter));
  const filterDef = slotFilter ? defs.find((d) => d.id === slotFilter) : null;

  return (
    <div className="space-y-8">
      {filterDef && (
        <div className="flex items-center justify-between gap-3 rounded-md bg-white px-3 py-2 text-sm">
          <span>
            Showing evidence for <strong>{filterDef.label}</strong>
          </span>
          <button type="button" onClick={onClearFilter} className="text-muted underline underline-offset-2 hover:text-ink">
            Show everything
          </button>
        </div>
      )}

      {(!slotFilter || confirmed.length > 0) && (
        <Group state="confirmed" title="Confirmed" count={confirmed.length} hint="Said clearly. The quote shows exactly where.">
          {confirmed.length === 0 && <Empty>Nothing is specific enough to confirm yet.</Empty>}
          {confirmed.map((i) => (
            <Row key={i.id} item={i} active={activeId === i.id} onPick={onPick}>
              <Action onClick={() => onStatus(i.id, "unclear")}>Mark as unclear</Action>
              <Action onClick={() => onRemove(i.id)}>Remove</Action>
            </Row>
          ))}
        </Group>
      )}

      {(!slotFilter || unclear.length > 0) && (
        <Group state="unclear" title="Unclear" count={unclear.length} hint="Mentioned, but vague, soft, or open to more than one reading.">
          {unclear.length === 0 && <Empty>No vague wording found.</Empty>}
          {unclear.map((i) => (
            <Row key={i.id} item={i} active={activeId === i.id} onPick={onPick}>
              <Action onClick={() => onStatus(i.id, "confirmed")}>It&apos;s clear enough</Action>
              <Action onClick={() => onRemove(i.id)}>Remove</Action>
            </Row>
          ))}
        </Group>
      )}

      {(!slotFilter || missing.length > 0) && (
        <Group state="missing" title="Missing" count={missing.length} hint="Decisions a project like this needs that the message never touches.">
          {missing.length === 0 && <Empty>Every key decision is at least mentioned.</Empty>}
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {missing.map((d) => (
              <li key={d.id} className="border-t border-line py-2.5">
                <p className="font-medium">{d.label}</p>
                <p className="text-sm text-muted">{d.why}</p>
              </li>
            ))}
          </ul>
        </Group>
      )}

      {!slotFilter && analysis.unverified.length > 0 && (
        <section className="rounded-md border border-line bg-white/60 p-4">
          <h3 className="font-semibold">Left out: quotes that weren&apos;t in the message</h3>
          <p className="text-sm text-muted">The AI suggested these, but the exact words it quoted don&apos;t appear in the message, so they can&apos;t count as anything.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {analysis.unverified.map((u, n) => (
              <li key={n}>
                <s className="text-muted">{u.text}</s> <span className="font-serif italic">quoted as &ldquo;{u.quote || "nothing"}&rdquo;</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Group({
  state,
  title,
  count,
  hint,
  children,
}: {
  state: "confirmed" | "unclear" | "missing";
  title: string;
  count: number;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <Swatch state={state} />
        {title}
        <span className="font-normal text-muted">{count}</span>
      </h3>
      <p className="mb-3 text-sm text-muted">{hint}</p>
      {children}
    </section>
  );
}

function Row({ item, active, onPick, children }: { item: Item; active: boolean; onPick: (id: string) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);
  const ok = item.status === "confirmed";
  return (
    <div
      ref={ref}
      onClick={() => onPick(item.id)}
      className={`mb-2 cursor-pointer rounded-md border bg-white px-3.5 py-2.5 ${active ? "border-ink" : "border-transparent hover:border-line"}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-medium">{plain(item)}</span>
        <span className="text-xs text-muted">{CATEGORY[item.category]}</span>
      </div>
      <p className="font-serif text-[16px] italic">
        <span className={ok ? "mark-ok" : "mark-unc"}>&ldquo;{item.quote}&rdquo;</span>
      </p>
      {item.reason && !ok && <p className="mt-1 text-sm text-amber-ink">{item.reason}</p>}
      <div className="mt-1.5 flex gap-4 text-xs">{children}</div>
    </div>
  );
}

function Action({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="text-muted underline decoration-line underline-offset-2 hover:text-ink hover:decoration-ink"
    >
      {children}
    </button>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm italic text-muted">{children}</p>;
}
