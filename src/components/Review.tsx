"use client";

import { useEffect, useRef } from "react";
import { plain } from "@/lib/brief";
import { checklist } from "@/lib/checklists";
import { conflictKey, type Final } from "@/lib/engine/finalise";
import type { Point, Status } from "@/lib/engine/types";
import type { SlotId } from "@/lib/types";
import { StatusMark } from "./Icon";

const KIND: Record<Point["category"], string> = {
  deliverable: "Deliverable",
  feature: "Feature",
  constraint: "Setup",
  date: "Date",
  responsibility: "Who does what",
  budget: "Budget",
  style: "Style",
  conflict: "Contradiction",
  other: "Detail",
};

function tag(p: Point) {
  if (p.status === "optional") return "Wish";
  if (p.note === "client asked") return "Client asked";
  if (p.note === "client has") return "Client has";
  if (p.note === "risk" || p.note === "terms" || p.note === "to discuss") return p.text.split(":")[0];
  if (p.text.startsWith("Left to you")) return "Left to you";
  if (p.text.startsWith("Not decided")) return "Client unsure";
  return KIND[p.category];
}

// One quote can settle two decisions ("UPI" is a feature and, for a store, how payment works).
// It's shown once, naming both, and an action on it applies to both.
type Item = { p: Point; all: Point[]; tag: string };
function merge(points: Point[], tagOf: (p: Point) => string, slotName: (p: Point) => string): Item[] {
  const out: Item[] = [];
  const at = new Map<string, Item>();
  for (const p of points) {
    const key = `${p.m}:${p.start}:${p.end}:${p.status}`;
    const it = at.get(key);
    if (it) it.all.push(p);
    else {
      const item = { p, all: [p], tag: "" };
      at.set(key, item);
      out.push(item);
    }
  }
  for (const it of out) it.tag = it.all.length === 1 ? tagOf(it.p) : [...new Set(it.all.map(slotName))].join(", ");
  return out;
}

export default function Review({
  review,
  activeId,
  slotFilter,
  onClearFilter,
  onPick,
  onSet,
  onDismissConflict,
}: {
  review: Final;
  activeId: string | null;
  slotFilter: SlotId | null;
  onClearFilter: () => void;
  onPick: (id: string) => void;
  onSet: (ps: Point[], s: Status | "removed") => void;
  onDismissConflict: (key: string) => void;
}) {
  const defs = checklist(review.projectType);
  const inFilter = (p: Point) => !slotFilter || p.slot === slotFilter;
  const active = review.points.filter((p) => !p.replacedBy && inFilter(p));
  const confirmed = active.filter((p) => p.status === "confirmed");
  const unclear = active.filter((p) => p.status === "unclear" || p.status === "optional");
  const excluded = active.filter((p) => p.status === "excluded");
  const replaced = review.points.filter((p) => p.replacedBy && inFilter(p));
  const conflicts = review.conflicts.filter((c) => !slotFilter || c.slot === slotFilter);
  const missing = defs.filter((d) => review.slots[d.id] === "missing" && (!slotFilter || d.id === slotFilter));
  const filterDef = slotFilter ? defs.find((d) => d.id === slotFilter) : null;
  const byId = new Map(review.points.map((p) => [p.id, p]));
  const label = (m: number) => (m === 0 ? "request" : `reply ${m}`);
  const slotName = (p: Point) => defs.find((d) => d.id === p.slot)?.label ?? KIND[p.category];
  // "80 products" says more as "Products" than as "Deliverable".
  const tagged = (p: Point) => (p.slot === "scope" && tag(p) === KIND[p.category] ? slotName(p) : tag(p));
  const rowsOf = (ps: Point[], tagOf: (p: Point) => string = tagged) => merge(ps, tagOf, slotName);
  const set = (it: Item, s: Status | "removed") => onSet(it.all, s);
  const isActive = (it: Item) => it.all.some((p) => p.id === activeId);
  const okRows = rowsOf(confirmed);
  const uncRows = rowsOf(unclear);
  const outRows = rowsOf(excluded, () => "Out of scope");

  if (review.notARequest) {
    return (
      <div className="rounded-2xl bg-white px-5 py-6">
        <h3 className="text-lg font-semibold">This doesn&apos;t read like a project request</h3>
        <p className="mt-1 text-muted">
          There is nothing about what to make, by when, or for how much. Paste the client&apos;s message about the work itself: a WhatsApp chat, an email or your call notes.
        </p>
      </div>
    );
  }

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

      {conflicts.length > 0 && (
        <section aria-labelledby="h-conflicts" className="rounded-2xl bg-amber-soft p-4">
          <h3 id="h-conflicts" className="flex items-center gap-2 text-lg font-semibold text-amber-ink">
            <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-amber-ink text-xs text-white">!</span>
            Doesn&apos;t add up <span className="font-normal">{conflicts.length}</span>
          </h3>
          <p className="mb-3 text-sm text-amber-ink">Settle these with the client before you quote.</p>
          {conflicts.map((c) => (
            <div key={conflictKey(c)} className="mb-2 rounded-lg border-l-4 border-amber bg-white px-3.5 py-2.5 last:mb-0">
              <p className="font-medium">{c.text}</p>
              <p className="font-serif text-[16px] italic">
                <span className="mark-unc">&ldquo;{c.a.quote}&rdquo;</span> <span className="not-italic text-muted">and</span>{" "}
                <span className="mark-unc">&ldquo;{c.b.quote}&rdquo;</span>
              </p>
              <div className="mt-1.5 text-xs">
                <Action onClick={() => onDismissConflict(conflictKey(c))}>It&apos;s fine, ignore this</Action>
              </div>
            </div>
          ))}
        </section>
      )}

      {(!slotFilter || confirmed.length > 0) && (
        <Group state="confirmed" title="Confirmed" count={okRows.length}>
          {confirmed.length === 0 && <Empty>Nothing is specific enough to confirm yet.</Empty>}
          {confirmed.length > 0 && (
            <Rows>
          {okRows.map((it) => (
            <Row key={it.p.id} p={it.p} tag={it.tag} from={review.messages.length > 1 ? label(it.p.m) : null} active={isActive(it)} onPick={onPick}>
              <Action onClick={() => set(it, "unclear")}>Mark as unclear</Action>
              <Action onClick={() => set(it, "removed")}>Remove</Action>
            </Row>
          ))}
            </Rows>
          )}
        </Group>
      )}

      {(!slotFilter || unclear.length > 0) && (
        <Group state="unclear" title="Unclear" count={uncRows.length}>
          {unclear.length === 0 && <Empty>Nothing vague or half-decided found.</Empty>}
          {unclear.length > 0 && (
            <Rows>
          {uncRows.map((it) => (
            <Row key={it.p.id} p={it.p} tag={it.tag} from={review.messages.length > 1 ? label(it.p.m) : null} active={isActive(it)} onPick={onPick}>
              <Action onClick={() => set(it, "confirmed")}>It&apos;s clear enough</Action>
              {it.p.status === "optional" && <Action onClick={() => set(it, "excluded")}>Not wanted</Action>}
              <Action onClick={() => set(it, "removed")}>Remove</Action>
            </Row>
          ))}
            </Rows>
          )}
        </Group>
      )}

      {(!slotFilter || missing.length > 0) && (
        <Group state="missing" title="Missing" count={missing.length} hint="Not mentioned yet. Each one changes the price or the timeline.">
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

      {excluded.length > 0 && (
        <section aria-labelledby="h-out">
          <h3 id="h-out" className="flex items-center gap-2 text-lg font-semibold">
            <StatusMark state="excluded" />
            Not wanted <span className="font-normal text-muted">{outRows.length}</span>
          </h3>
          <p className="mb-3 text-sm text-muted">The client said no to these. They go into &ldquo;Not included&rdquo; in the brief, which protects you from scope creep later.</p>
          <Rows>
          {outRows.map((it) => (
            <Row key={it.p.id} p={it.p} tag={it.tag} from={review.messages.length > 1 ? label(it.p.m) : null} active={isActive(it)} onPick={onPick}>
              <Action onClick={() => set(it, "confirmed")}>Wanted after all</Action>
              <Action onClick={() => set(it, "removed")}>Remove</Action>
            </Row>
          ))}
          </Rows>
        </section>
      )}

      {!slotFilter && replaced.length > 0 && (
        <details className="rounded-md bg-white/60 px-4 py-3">
          <summary className="cursor-pointer font-semibold">Replaced by something said later ({replaced.length})</summary>
          <ul className="mt-2 space-y-1.5 text-sm">
            {replaced.map((p) => {
              const by = byId.get(p.replacedBy!);
              return (
                <li key={p.id}>
                  <s className="text-muted">&ldquo;{p.quote}&rdquo;</s> <span className="text-muted">({label(p.m)})</span> became{" "}
                  <span className="font-serif italic">&ldquo;{by?.quote}&rdquo;</span> <span className="text-muted">({label(by?.m ?? 0)})</span>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {!slotFilter && review.setAside.length > 0 && (
        <details className="rounded-md bg-white/60 px-4 py-3">
          <summary className="cursor-pointer font-semibold">Not read as the client&apos;s words ({review.setAside.length})</summary>
          <p className="mt-1 text-sm text-muted">Your own lines in a pasted chat, and lines that try to instruct the AI. Nothing in them counts.</p>
          <ul className="mt-2 space-y-1 font-serif text-[15px] italic text-muted">
            {review.setAside.map((a, i) => (
              <li key={i}>&ldquo;{a.quote}&rdquo;</li>
            ))}
          </ul>
        </details>
      )}

      {!slotFilter && review.unverified.length > 0 && (
        <details className="rounded-md bg-white/60 px-4 py-3">
          <summary className="cursor-pointer font-semibold">AI suggestions left out ({review.unverified.length})</summary>
          <p className="mt-1 text-sm text-muted">The AI quoted words that aren&apos;t in the message, so these can&apos;t count as anything.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {review.unverified.map((u, n) => (
              <li key={n}>
                <s className="text-muted">{u.text}</s> <span className="font-serif italic">quoted as &ldquo;{u.quote}&rdquo;</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Group({ state, title, count, hint, children }: { state: "confirmed" | "unclear" | "missing"; title: string; count: number; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <StatusMark state={state} />
        {title}
        <span className="font-normal text-muted">{count}</span>
      </h3>
      {hint && <p className="mb-3 text-sm text-muted">{hint}</p>}
      {children}
    </section>
  );
}

function Row({ p, tag, from, active, onPick, children }: { p: Point; tag: string; from: string | null; active: boolean; onPick: (id: string) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);
  const cls = p.status === "confirmed" ? "mark-ok" : p.status === "excluded" ? "mark-out" : p.status === "optional" ? "mark-wish" : "mark-unc";
  const label = plain(p);
  // When the label only repeats the quote ("pay online" / "pay online"), show the quote once.
  const same = label.toLowerCase().replace(/\W+/g, " ").trim() === p.quote.toLowerCase().replace(/\W+/g, " ").trim();
  return (
    <div
      ref={ref}
      onClick={() => onPick(p.id)}
      className={`cursor-pointer border-t border-line px-3.5 py-2.5 first:border-t-0 ${active ? "bg-mist shadow-[inset_3px_0_0_var(--color-ink)]" : "hover:bg-mist/50"}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        {same ? (
          <span className="font-serif text-[16px] italic">
            <span className={cls}>&ldquo;{p.quote}&rdquo;</span>
          </span>
        ) : (
          <span className="font-medium">{label.charAt(0).toUpperCase() + label.slice(1)}</span>
        )}
        <span className="ml-auto flex flex-wrap items-baseline justify-end gap-x-4 gap-y-1 text-xs">
          <span className="text-muted">
            {tag}
            {from && ` · ${from}`}
          </span>
          <span className="flex gap-x-4">{children}</span>
        </span>
      </div>
      {!same && (
        <p className="font-serif text-[16px] italic">
          <span className={cls}>&ldquo;{p.quote}&rdquo;</span>
        </p>
      )}
      {p.reason && p.status !== "confirmed" && <p className="mt-1 text-sm text-amber-ink">{p.reason}</p>}
    </div>
  );
}

function Rows({ children }: { children: React.ReactNode }) {
  return <div className="overflow-hidden rounded-xl bg-white">{children}</div>;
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
