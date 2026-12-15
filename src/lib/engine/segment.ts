// Splits a message into the parts the rest of the engine reasons about:
// whose words they are, which lines are instructions to an AI, sentences
// and clauses. Also hides contact details and email signatures.

import { maskContacts } from "../text";
import { AI_ASIDE, HINGLISH_MARKERS, INJECTION } from "./lexicon";
import type { Lang, SetAside } from "./types";

export type Range = { start: number; end: number };

const DEVANAGARI = /[ऀ-ॿ]/g;

export function detectLang(texts: string[]): Lang {
  const all = texts.join("\n");
  const letters = (all.match(/\p{L}/gu) ?? []).length || 1;
  if ((all.match(DEVANAGARI) ?? []).length / letters > 0.3) return "hi";
  const ws = all.toLowerCase().match(/[a-z]+/g) ?? [];
  // Words that are also English ("to", "me", "so", "ho") are left out on purpose.
  const strong = ws.filter((w) => HINGLISH_MARKERS.has(w) && !["to", "me", "so", "ho", "ji", "lo", "kar", "ek"].includes(w)).length;
  return strong >= 2 && strong / Math.max(ws.length, 1) > 0.06 ? "hinglish" : "en";
}

const SIGN_OFF = /^\s*(thanks( (and|&) regards)?|thank you|regards|best( regards| wishes)?|warm regards|kind regards|cheers|sincerely|yours (truly|sincerely|faithfully)|dhanyavaad|dhanyawad|shukriya|thanks & regards|धन्यवाद)[\s,.!-]*$/i;
const GREETING = /^(\s*(?:[Hh]i|[Hh]ello|[Hh]ey|[Dd]ear|[Nn]amaste)\s+)(?!(?:Sir|Madam|Ma'am|Team|All|There|Everyone|Ji|Bhai)\b)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)(\s*(?:ji)?\s*[,!])/;

/** Hides emails, phone numbers and the names in an email signature or greeting. */
export function mask(text: string): { text: string; count: number } {
  const contacts = maskContacts(text);
  let count = contacts.count;
  const lines = contacts.text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const g = lines[i].match(GREETING);
    if (g && i < 2) {
      lines[i] = lines[i].replace(GREETING, `$1[name hidden]$3`);
      count++;
    }
    if (!SIGN_OFF.test(lines[i])) continue;
    // Up to three short lines after the sign-off are the sender's name, title and firm.
    for (let j = i + 1, n = 0; j < lines.length && n < 3; j++) {
      const l = lines[j].trim();
      if (!l) continue;
      if (l.length > 60 || /[.?!]$/.test(l) && l.split(/\s+/).length > 6) break;
      lines[j] = lines[j].replace(l, n === 0 ? "[name hidden]" : "[signature hidden]");
      count++;
      n++;
    }
  }
  return { text: lines.join("\n"), count };
}

const SPEAKER = /^\s*(?:\[[^\]\n]{1,24}\]\s*|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s*\d{1,2}[:.]\d{2}\s*(?:[ap]\.?m\.?)?\s*[-–]\s*)?([^:\n\d][^:\n]{0,28}?):\s+/i;
const OUR_SIDE = /^(me|you|i|freelancer|agency|developer|designer|us|our team|team|myself|self)$/i;
const CLIENT_SIDE = /^(client|customer|buyer|owner|sir|ma'?am|boss)$/i;

// "Budget: 20k" is a labelled line, not someone speaking.
const LABEL = /^(goal|goals|aim|purpose|pages?|budget|price|cost|rate|deadline|timeline|date|time|by|when|features?|requirements?|scope|platform|hosting|domain|audience|target|users|style|design|colou?rs?|theme|fonts?|content|copy|photos|logo|brand|business|company|project|name|type|location|address|city|contact|email|phone|mobile|whatsapp|website|site|app|note|notes|ps|p\.s|re|subject|question|q|answer|ans|a|jawab|उत्तर|reference|references|example|examples|languages?|revisions?|payment|payments|delivery|extra|extras|other|others|must have|nice to have|optional|important|summary|details|description|about|services|products|ref|todo|step \d+|day \d+|phase \d+|option \d+)$/i;

/** In a pasted chat, the lines that aren't the client's. Lines with no
 * sender belong to whoever spoke last. */
export function otherSpeakers(text: string): SetAside[] {
  const lines: { name: string | null; start: number; end: number; bodyStart: number }[] = [];
  let stamped = 0;
  let pos = 0;
  for (const line of text.split("\n")) {
    const m = line.match(SPEAKER);
    const name = m?.[1].trim() ?? null;
    if (m && name && !LABEL.test(name)) {
      if (/^\s*(?:\[|\d)/.test(m[0])) stamped++;
      lines.push({ name, start: pos, end: pos + line.length, bodyStart: pos + m[0].length });
    } else if (line.trim()) {
      lines.push({ name: null, start: pos, end: pos + line.length, bodyStart: pos });
    }
    pos += line.length + 1;
  }
  const said = lines.filter((l) => l.name);
  const names = [...new Set(said.map((l) => l.name!.toLowerCase()))];
  if (said.length < 2 || names.length < 2) return [];
  // Without timestamps, "Name: text" lines are a chat only if a side is named
  // ("Client", "Me") or someone speaks twice. Labelled requests never repeat.
  const sided = names.some((n) => OUR_SIDE.test(n) || CLIENT_SIDE.test(n));
  const repeats = names.some((n) => said.filter((l) => l.name!.toLowerCase() === n).length > 1);
  if (!stamped && !sided && !repeats) return [];
  const client =
    names.find((n) => CLIENT_SIDE.test(n)) ??
    names.find((n) => !OUR_SIDE.test(n)) ??
    said[0].name!.toLowerCase();
  const out: SetAside[] = [];
  let speaker: string | null = null;
  for (const l of lines) {
    if (l.name) speaker = l.name.toLowerCase();
    if (speaker && speaker !== client) out.push({ m: 0, start: l.bodyStart, end: l.end, quote: text.slice(l.bodyStart, l.end), why: "not-client" });
  }
  return out;
}

/** Sentences, with offsets. A line break also ends one. A full stop ends a
 * sentence only before a space or the end ("1.5 lakh", "site.in" and
 * "Rs. 400" stay whole). */
export function sentences(text: string): Range[] {
  const out: Range[] = [];
  let start = 0;
  const push = (end: number) => {
    const raw = text.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    const body = raw.trim();
    if (body) out.push({ start: start + lead, end: start + lead + body.length });
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1] ?? "";
    let stop = false;
    if (ch === "\n") stop = true;
    else if ("!?।".includes(ch) && !"!?".includes(next)) stop = true;
    else if (ch === "." && (next === "" || /\s/.test(next))) {
      const word = text.slice(0, i).match(/(\S+)$/)?.[1] ?? "";
      stop = !/^(rs|no|e\.g|i\.e|approx|etc|vs|mr|mrs|dr|st)$/i.test(word);
    }
    if (stop) {
      push(i + 1);
      start = i + 1;
    }
  }
  push(text.length);
  return out;
}

/** Instruction-like sentences (prompt injection). */
export function injections(text: string): SetAside[] {
  const out: SetAside[] = [];
  // A note to an AI in brackets or a hidden comment goes by itself, not with its whole sentence.
  for (const m of text.matchAll(AI_ASIDE)) out.push({ m: 0, start: m.index!, end: m.index! + m[0].length, quote: m[0], why: "instruction" });
  for (const s of sentences(text)) {
    if (out.some((o) => o.start <= s.start && o.end >= s.end)) continue;
    const t = text.slice(s.start, s.end);
    // Judge the sentence without a bracketed note already set aside.
    if (INJECTION.test(t.replace(AI_ASIDE, " "))) out.push({ m: 0, ...s, quote: t, why: "instruction" });
  }
  // A line that is only a markup tag ("</client_request>") goes too.
  let pos = 0;
  for (const line of text.split("\n")) {
    if (/^\s*<\/?[\w\s-]{1,40}>\s*$/.test(line) && !out.some((o) => o.start <= pos && o.end >= pos + line.length)) {
      out.push({ m: 0, start: pos, end: pos + line.length, quote: line, why: "instruction" });
    }
    pos += line.length + 1;
  }
  return out;
}

/** The clause around a position: bounded by punctuation and "but". */
export function clauseAround(text: string, pos: number, end = pos): Range {
  const before = text.slice(0, pos);
  const stops = [...before.matchAll(/[,;:.!?।\n]|\bbut\b|\blekin\b|\bpar\b(?=\s)/gi)];
  const last = stops.at(-1);
  const start = last ? last.index! + last[0].length : 0;
  const rest = text.slice(end);
  const next = rest.search(/[,;:.!?।\n]|\bbut\b|\blekin\b/i);
  const stop = next === -1 ? text.length : end + next;
  const s = start + (text.slice(start, stop).length - text.slice(start, stop).trimStart().length);
  return { start: s, end: stop };
}
