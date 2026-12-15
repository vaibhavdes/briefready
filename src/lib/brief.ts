import { checklist } from "./checklists";
import { rupeeValues } from "./engine/facts";
import type { Final } from "./engine/finalise";
import type { Lang, Point, ThreadQuestion } from "./engine/types";

export type Source = "client" | "you" | "tbc";

export type BriefField = {
  key: string;
  label: string;
  value: string;
  source: Source;
  quotes: string[];
  pending: string[];
};

export type Row = { id: string; text: string; quote?: string; source: Source };

export type Edits = {
  fields: Record<string, string>;
  removed: string[];
  renamed: Record<string, string>;
  added: Row[];
};

export const NO_EDITS: Edits = { fields: {}, removed: [], renamed: {}, added: [] };
export const TBC = "To be confirmed";

/** "Feature: menu" → "menu"; "Not wanted: blog" → "blog". */
export function plain(p: Pick<Point, "text">) {
  return p.text.replace(/^[A-Z][\w ]{1,22}: /, "");
}

const INR = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const USD = (n: number) => `$${Math.round(n / 85).toLocaleString("en-US")}`;

/** "budget 20k tak" → "Up to ₹20,000"; "website" → "Website". */
function readable(p: Point) {
  const t = plain(p);
  if (p.slot === "budget") {
    const vals = rupeeValues(p.quote).filter((v) => v >= 100);
    if (vals.length) {
      const q = p.quote.toLowerCase();
      const fmt = /\$|usd|dollar/.test(q) ? USD : INR;
      if (vals.length > 1 && Math.min(...vals) !== Math.max(...vals)) return `${fmt(Math.min(...vals))} to ${fmt(Math.max(...vals))}`;
      const v = fmt(vals[0]);
      if (/\b(tak|max|maximum|under|up ?to|upto|within|below|se kam|not more)\b|तक/.test(q)) return `Up to ${v}`;
      if (/\b(around|about|approx\w*|lagbhag|roughly|near)\b|~|लगभग/.test(q)) return `About ${v}`;
      return v;
    }
  }
  // "Products 150" → "150 products".
  const flip = p.slot === "scope" && t.match(/^(products?|items)\s+(\d[\d,]*\+?)$/i);
  if (flip) return `${flip[2]} ${flip[1].toLowerCase().replace(/^product$/, "products")}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function unique(xs: string[]) {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = x.toLowerCase().trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function buildBrief(r: Final, edits: Edits) {
  const active = r.points.filter((p) => !p.replacedBy);
  const confirmed = active.filter((p) => p.status === "confirmed");
  const titlePoint = confirmed.find((p) => p.slot === "deliverable");
  const what = titlePoint ? plain(titlePoint) : "";
  const autoTitle = what ? `Project brief: ${what.charAt(0).toUpperCase()}${what.slice(1)}` : "Project brief";

  const field = (key: string, label: string, generated: string, quotes: string[], pending: string[]): BriefField => {
    const edited = edits.fields[key];
    return {
      key,
      label,
      value: edited ?? generated,
      source: edited !== undefined && edited !== generated ? "you" : generated !== TBC ? "client" : "tbc",
      quotes,
      pending,
    };
  };

  // For a store, "UPI" settles how payment works; it isn't listed again under features.
  const paySpan = (p: Point) => `${p.m}:${p.start}:${p.end}`;
  const payment = new Set(active.filter((p) => p.slot === "platform" && p.category === "constraint" && p.text.startsWith("Payments and delivery")).map(paySpan));
  const fields: BriefField[] = checklist(r.projectType).map((def) => {
    const mine = active.filter((p) => p.slot === def.id && !(def.id === "features" && payment.has(paySpan(p))));
    const yes = mine.filter((p) => p.status === "confirmed");
    const pending = mine.filter((p) => p.status === "unclear").map((p) => p.quote);
    const paidOnly = def.id === "features" && !yes.length && active.some((p) => p.slot === "features" && p.status === "confirmed" && payment.has(paySpan(p)));
    const payLabel = checklist(r.projectType).find((d) => d.id === "platform")?.label ?? "payments";
    const value = yes.length ? unique(yes.map(readable)).join(", ") : paidOnly ? `Online payment (see ${payLabel})` : TBC;
    return field(def.id, def.label, value, yes.map((p) => p.quote), pending);
  });

  // Payment terms aren't one of the decisions, but when the client brings them up they belong in the brief.
  const terms = active.filter((p) => p.text.startsWith("Payment terms:"));
  if (terms.length || edits.fields.payTerms !== undefined) {
    const agreed = terms.filter((p) => p.status === "confirmed");
    fields.push(field("payTerms", "Payment terms", agreed.length ? unique(agreed.map(readable)).join(", ") : TBC, agreed.map((p) => p.quote), terms.filter((p) => p.status === "unclear").map((p) => p.quote)));
  }

  const out = active.filter((p) => p.status === "excluded");
  fields.push(field("outOfScope", "Not included", out.length ? unique(out.map(readable)).join(", ") : TBC, out.map((p) => p.quote), []));
  const later = active.filter((p) => p.status === "optional");
  if (later.length || edits.fields.later !== undefined) {
    fields.push(field("later", "Maybe later (not in this price)", later.length ? unique(later.map(readable)).join(", ") : TBC, later.map((p) => p.quote), []));
  }

  // Payment methods become one checklist line: "Payment: UPI, cash on delivery".
  const pays = confirmed.filter((p) => p.slot === "features" && payment.has(paySpan(p)));
  const methods = pays.filter((p) => !/^(?:online )?payments?$/i.test(p.quote.trim()));
  const payRow: Row[] = pays.length && !edits.removed.includes(rowId(pays[0]))
    ? (() => {
        const id = rowId(pays[0]);
        const auto = methods.length ? `Payment: ${unique(methods.map((p) => plain(p))).join(", ")}` : readable(pays[0]);
        return [{ id, text: edits.renamed[id] ?? auto, quote: pays.map((p) => p.quote).join(", "), source: (edits.renamed[id] && edits.renamed[id] !== auto ? "you" : "client") as Source }];
      })()
    : [];
  const rows: Row[] = [
    ...confirmed
      .filter((p) => !pays.includes(p))
      .filter((p) => p.category === "deliverable" || p.category === "feature")
      .filter((p) => !edits.removed.includes(rowId(p)))
      .filter((p, i, all) => all.findIndex((x) => plain(x).toLowerCase() === plain(p).toLowerCase()) === i)
      .map((p) => {
        const id = rowId(p);
        return { id, text: edits.renamed[id] ?? readable(p), quote: p.quote, source: (edits.renamed[id] && edits.renamed[id] !== readable(p) ? "you" : "client") as Source };
      }),
    ...payRow,
    ...edits.added.filter((x) => !edits.removed.includes(x.id)).map((x) => ({ ...x, text: edits.renamed[x.id] ?? x.text })),
  ];

  return { title: edits.fields.title ?? autoTitle, fields, rows };
}

const rowId = (p: Point) => `${p.m}:${p.start}`;

const TAG: Record<Source, string> = { client: "Client said", you: "Added by me", tbc: "Needs the client's answer" };

export function briefToMarkdown(b: ReturnType<typeof buildBrief>, r: Final, version: number) {
  const lines = [`# ${b.title}`, "", `_Version ${version}. Anything marked "${TBC}" still needs the client's answer._`, ""];
  for (const f of b.fields) {
    lines.push(`**${f.label}:** ${f.value}`);
    if (f.source === "client" && f.quotes.length) lines.push(`  _${TAG.client}: ${f.quotes.map((q) => `"${q}"`).join(", ")}_`);
    if (f.source === "you") lines.push(`  _${TAG.you}, not confirmed by the client_`);
    if (f.pending.length) lines.push(`  _Still unclear: ${f.pending.map((q) => `"${q}"`).join(", ")}_`);
  }
  lines.push("", "## Deliverables checklist", "");
  if (b.rows.length === 0) lines.push(`- [ ] ${TBC}`);
  for (const x of b.rows) lines.push(`- [ ] ${x.text}${x.source === "you" ? " _(added by me)_" : ""}`);
  lines.push("", "## The conversation", "");
  r.messages.forEach((m, i) => {
    lines.push(`**${i === 0 ? "Request" : `Reply ${i}`}**`, "", ...m.text.split("\n").map((l) => `> ${l}`), "");
  });
  return lines.join("\n");
}

export function briefToText(b: ReturnType<typeof buildBrief>, version: number) {
  const lines = [`${b.title.toUpperCase()} (version ${version})`, ""];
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
  for (const x of b.rows) lines.push(`- ${x.text}`);
  return lines.join("\n");
}

const WRAP: Record<Lang, { chat: [string, string]; email: [string, string]; link: string }> = {
  en: {
    chat: ["Hi! Before I send you a quote, a few quick questions so we're on the same page:", "Short answers are perfectly fine. Thanks!"],
    email: [
      "Subject: A few questions before we start\n\nHi,\n\nThanks for reaching out. Before I put together a quote, I'd like to check a few details so we're both expecting the same thing:",
      "A line or two for each is enough. Once I have these, I'll send over the scope and price.\n\nBest regards",
    ],
    link: "Easier on the phone: tap to answer, then send the answers back here:",
  },
  hinglish: {
    chat: ["Hi! Quote bhejne se pehle kuch chhote sawaal, taaki hum dono ek page pe rahein:", "Chhote jawab bhi chalenge. Thanks!"],
    email: [
      "Subject: Kaam shuru karne se pehle kuch sawaal\n\nNamaste,\n\nMessage ke liye thanks. Quote banane se pehle kuch cheezein confirm karni hain:",
      "Har ek ka ek-do line ka jawab kaafi hai. Uske baad main scope aur price bhej dunga.\n\nDhanyavaad",
    ],
    link: "Phone pe aasaan: link kholiye, jawab chuniye, aur yahan wapas bhej dijiye:",
  },
  hi: {
    chat: ["नमस्ते! कोटेशन भेजने से पहले कुछ छोटे सवाल, ताकि हम दोनों एक जैसी बात समझें:", "छोटे जवाब भी चलेंगे। धन्यवाद!"],
    email: [
      "विषय: काम शुरू करने से पहले कुछ सवाल\n\nनमस्ते,\n\nसंदेश के लिए धन्यवाद। कोटेशन बनाने से पहले कुछ बातें पक्की करनी हैं:",
      "हर सवाल का एक-दो लाइन का जवाब काफ़ी है। उसके बाद मैं काम और कीमत भेज दूँगा।\n\nधन्यवाद",
    ],
    link: "फ़ोन पर आसान: लिंक खोलिए, जवाब चुनिए, और यहाँ वापस भेज दीजिए:",
  },
};

function numbered(qs: Pick<ThreadQuestion, "text" | "options">[], style: "chat" | "email") {
  return qs
    .map((q, i) => {
      const opts = q.options.length ? (style === "chat" ? `\n   (${q.options.join(" / ")})` : `\n   Options: ${q.options.join(", ")}`) : "";
      return `${i + 1}. ${q.text}${opts}`;
    })
    .join("\n");
}

export function questionsMessage(qs: Pick<ThreadQuestion, "text" | "options">[], lang: Lang, style: "chat" | "email", link?: string) {
  const w = WRAP[lang];
  const [head, tail] = w[style];
  return `${head}\n\n${numbered(qs, style)}${link ? `\n\n${w.link}\n${link}` : ""}\n\n${tail}`;
}
