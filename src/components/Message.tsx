"use client";

import type { Item, VagueHit } from "@/lib/types";

type Piece = { text: string; item?: Item };

// Splits the request into plain text and highlighted spans. Where marks
// overlap, Unclear wins, because that's the one that needs attention.
function pieces(text: string, items: Item[], vague: VagueHit[]): Piece[] {
  const owner: (Item | undefined)[] = new Array(text.length);
  // Soft phrases like "if possible" sit outside the quote they soften; mark them too.
  for (const it of items) {
    if (!it.softener) continue;
    const h = vague.find((v) => v.term === it.softener && v.start >= it.start - 40 && v.start <= it.end + 40);
    if (h) for (let i = h.start; i < h.end; i++) owner[i] = it;
  }
  const ordered = [...items].sort((a, b) => (a.status === b.status ? 0 : a.status === "confirmed" ? -1 : 1));
  for (const it of ordered) for (let i = it.start; i < it.end && i < text.length; i++) owner[i] = it;
  const out: Piece[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = out[out.length - 1];
    if (last && last.item === owner[i]) last.text += text[i];
    else out.push({ text: text[i], item: owner[i] });
  }
  return out;
}

export default function Message({
  text,
  items,
  vague,
  activeId,
  onPick,
}: {
  text: string;
  items: Item[];
  vague: VagueHit[];
  activeId: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <p className="font-serif text-[19px] leading-[1.75] whitespace-pre-wrap break-words">
      {pieces(text, items, vague).map((p, i) =>
        p.item ? (
          <mark
            key={i}
            role="button"
            tabIndex={0}
            title={p.item.status === "confirmed" ? `Confirmed: ${p.item.text}` : `Unclear: ${p.item.text}`}
            onClick={() => onPick(p.item!.id)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(p.item!.id))}
            className={`text-inherit ${p.item.status === "confirmed" ? "mark-ok" : "mark-unc"} ${activeId === p.item.id ? "mark-active" : ""}`}
          >
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}
