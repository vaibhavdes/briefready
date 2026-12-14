"use client";

import type { Point, SetAside } from "@/lib/engine/types";

type Mark = { kind: "ok" | "unc" | "wish" | "out" | "old" | "aside"; point?: Point; title: string };
type Piece = { text: string; mark?: Mark };

const RANK: Record<Mark["kind"], number> = { aside: 0, old: 1, ok: 2, out: 3, wish: 4, unc: 5 };

function markOf(p: Point): Mark {
  if (p.replacedBy) return { kind: "old", point: p, title: `Replaced later: ${p.text}` };
  if (p.status === "confirmed") return { kind: "ok", point: p, title: `Confirmed: ${p.text}` };
  if (p.status === "excluded") return { kind: "out", point: p, title: /^not wanted:/i.test(p.text) ? p.text : `Not wanted: ${p.text}` };
  if (p.status === "optional") return { kind: "wish", point: p, title: `A wish, not agreed: ${p.text.replace(/^maybe:\s*/i, "")}` };
  return { kind: "unc", point: p, title: `Unclear: ${p.text}` };
}

// Where marks overlap, the one that needs attention wins.
function pieces(text: string, points: Point[], aside: SetAside[]): Piece[] {
  const owner: (Mark | undefined)[] = new Array(text.length);
  const put = (s: number, e: number, m: Mark) => {
    for (let i = Math.max(0, s); i < e && i < text.length; i++) if (!owner[i] || RANK[owner[i]!.kind] <= RANK[m.kind]) owner[i] = m;
  };
  for (const a of aside) put(a.start, a.end, { kind: "aside", title: a.why === "instruction" ? "Set aside: an instruction, not part of the project" : "Set aside: not the client's words" });
  for (const p of points) put(p.start, p.end, markOf(p));
  const out: Piece[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = out.at(-1);
    if (last && last.mark === owner[i]) last.text += text[i];
    else out.push({ text: text[i], mark: owner[i] });
  }
  return out;
}

export default function Conversation({
  messages,
  sources = [],
  points,
  setAside,
  activeId,
  onPick,
}: {
  messages: { role: string; text: string }[];
  /** Where each message came from, when it wasn't typed or pasted. */
  sources?: ("screenshot" | "voice" | undefined)[];
  points: Point[];
  setAside: SetAside[];
  activeId: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <ol className="space-y-3">
      {messages.map((m, i) => (
        <li key={i}>
          {(messages.length > 1 || sources[i]) && (
            <p className="mb-1 text-xs font-medium text-muted">
              {messages.length > 1 ? (i === 0 ? "Request" : `Reply ${i}`) : ""}
              {sources[i] && `${messages.length > 1 ? ", " : ""}${sources[i] === "screenshot" ? "read from a screenshot" : "written down from a voice note"}`}
            </p>
          )}
          <div className={`rounded-2xl bg-white px-4 py-3 ${i === 0 ? "rounded-tl-[4px]" : "rounded-tl-[4px] ring-1 ring-teal-soft"}`}>
            <p className="font-serif text-[18px] leading-[1.75] whitespace-pre-wrap break-words">
              {pieces(
                m.text,
                points.filter((p) => p.m === i),
                setAside.filter((a) => a.m === i),
              ).map((p, k) =>
                p.mark?.point ? (
                  <mark
                    key={k}
                    role="button"
                    tabIndex={0}
                    title={p.mark.title}
                    onClick={() => onPick(p.mark!.point!.id)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(p.mark!.point!.id))}
                    className={`mark-${p.mark.kind} ${activeId === p.mark.point.id ? "mark-active" : ""}`}
                  >
                    {p.text}
                  </mark>
                ) : p.mark ? (
                  <span key={k} title={p.mark.title} className="mark-aside">
                    {p.text}
                  </span>
                ) : (
                  <span key={k}>{p.text}</span>
                ),
              )}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
