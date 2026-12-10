import { checklist } from "./checklists";
import type { Analysis, Item, Question, SlotId } from "./types";

export type Source = "client" | "you" | "tbc";

export type BriefField = {
  key: SlotId | "outOfScope";
  label: string;
  value: string;
  source: Source;
  quotes: string[];
  pending: string[];
};

export type Row = { id: string; text: string; quote?: string; source: Source };

export type Edits = {
  fields: Partial<Record<BriefField["key"] | "title", string>>;
  removed: string[];
  renamed: Record<string, string>;
  added: Row[];
};

export const NO_EDITS: Edits = { fields: {}, removed: [], renamed: {}, added: [] };
export const TBC = "To be confirmed";

// Rule-matched items are labelled "Feature: menu"; the brief only needs "menu".
export function plain(item: Item) {
  return item.source === "rules" ? item.text.replace(/^[A-Z][\w ]{1,12}: /, "") : item.text;
}

export function buildBrief(a: Analysis, edits: Edits) {
  const confirmed = a.items.filter((i) => i.status === "confirmed");
  const titleItem = confirmed.find((i) => i.slot === "deliverable");
  const autoTitle = titleItem ? `Project brief: ${plain(titleItem)}` : "Project brief";

  const fields: BriefField[] = checklist(a.projectType).map((def) => {
    const mine = a.items.filter((i) => i.slot === def.id);
    const yes = mine.filter((i) => i.status === "confirmed");
    const pending = mine.filter((i) => i.status === "unclear").map((i) => i.quote);
    const generated = yes.length ? unique(yes.map(plain)).join(", ") : TBC;
    const edited = edits.fields[def.id];
    return {
      key: def.id,
      label: def.label,
      value: edited ?? generated,
      source: edited !== undefined && edited !== generated ? "you" : yes.length ? "client" : "tbc",
      quotes: yes.map((i) => i.quote),
      pending,
    };
  });

  const oos = edits.fields.outOfScope;
  fields.push({
    key: "outOfScope",
    label: "Not included",
    value: oos ?? TBC,
    source: oos !== undefined && oos !== TBC ? "you" : "tbc",
    quotes: [],
    pending: [],
  });

  const rows: Row[] = [
    ...confirmed
      .filter((i) => i.category === "deliverable" || i.category === "feature")
      .filter((i) => !edits.removed.includes(i.id))
      .map((i) => ({
        id: i.id,
        text: edits.renamed[i.id] ?? plain(i),
        quote: i.quote,
        source: (edits.renamed[i.id] && edits.renamed[i.id] !== plain(i) ? "you" : "client") as Source,
      })),
    ...edits.added.filter((r) => !edits.removed.includes(r.id)).map((r) => ({ ...r, text: edits.renamed[r.id] ?? r.text })),
  ];

  return { title: edits.fields.title ?? autoTitle, fields, rows };
}

function unique(xs: string[]) {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const TAG: Record<Source, string> = { client: "Client said", you: "Added by me", tbc: "Needs client's answer" };

export function briefToMarkdown(b: ReturnType<typeof buildBrief>, original: string) {
  const lines = [`# ${b.title}`, "", `_Draft. Anything marked "${TBC}" still needs the client's answer._`, ""];
  for (const f of b.fields) {
    lines.push(`**${f.label}:** ${f.value}`);
    if (f.source === "client" && f.quotes.length) lines.push(`  _${TAG.client}: ${f.quotes.map((q) => `"${q}"`).join(", ")}_`);
    if (f.source === "you") lines.push(`  _${TAG.you}, not confirmed by the client_`);
    if (f.pending.length) lines.push(`  _Still unclear: ${f.pending.map((q) => `"${q}"`).join(", ")}_`);
  }
  lines.push("", "## Deliverables checklist", "");
  if (b.rows.length === 0) lines.push(`- [ ] ${TBC}`);
  for (const r of b.rows) lines.push(`- [ ] ${r.text}${r.source === "you" ? " _(added by me)_" : ""}`);
  lines.push("", "## Original request", "", ...original.split("\n").map((l) => `> ${l}`));
  return lines.join("\n");
}

export function briefToText(b: ReturnType<typeof buildBrief>) {
  const lines = [b.title.toUpperCase(), ""];
  for (const f of b.fields) {
    const note =
      f.source === "client" && f.quotes.length
        ? ` (client said: ${f.quotes.map((q) => `"${q}"`).join(", ")})`
        : f.source === "you"
          ? " (added by me, not confirmed yet)"
          : "";
    lines.push(`${f.label}: ${f.value}${note}`);
  }
  lines.push("", "Deliverables:");
  if (b.rows.length === 0) lines.push(`- ${TBC}`);
  for (const r of b.rows) lines.push(`- ${r.text}`);
  return lines.join("\n");
}

function numbered(qs: Question[], style: "whatsapp" | "email") {
  return qs
    .map((q, i) => {
      const opts = q.options.length ? (style === "whatsapp" ? `\n   (${q.options.join(" / ")})` : `\n   Options: ${q.options.join(", ")}`) : "";
      return `${i + 1}. ${q.text}${opts}`;
    })
    .join("\n");
}

export function questionsForWhatsApp(qs: Question[]) {
  return `Hi! Before I send you a quote, a few quick questions so we're on the same page:\n\n${numbered(qs, "whatsapp")}\n\nShort answers are perfectly fine. Thanks!`;
}

export function questionsForEmail(qs: Question[]) {
  return `Subject: A few questions before we start\n\nHi,\n\nThanks for reaching out. Before I put together a quote, I'd like to check a few details so we're both expecting the same thing:\n\n${numbered(qs, "email")}\n\nA line or two for each is enough. Once I have these, I'll send over the scope and price.\n\nBest regards`;
}
