// Reviews a whole thread: the first request and every reply after it.
// Rules and the AI both propose points; only quotes found in the client's
// own words survive. The words around each point then decide what it is:
// agreed, not wanted ("blog nahi chahiye"), a wish ("if possible"), unsure,
// a question the client asked, or replaced by something said later.

import { checklist, detectProjectType, slotDef } from "../checklists";
import { locateQuote } from "../text";
import { scanVague } from "../vague";
import type { ProjectType, Risk, SlotId, VagueHit, VagueKind } from "../types";
import { daysUntil, findFacts, pageCount, rupees } from "./facts";
import * as L from "./lexicon";
import { compile, findPhrases, words, type Hit } from "./match";
import { clauseAround, detectLang, injections, mask, otherSpeakers, sentences } from "./segment";
import { slotStates } from "./finalise";
import { askTexts } from "./questions";
import type { Conflict, DraftPoint, Message, Point, SetAside, ThreadReview } from "./types";

export type ReviewInput = {
  messages: { role: "request" | "reply"; text: string }[];
  projectType?: ProjectType | null;
  /** AI suggestions, one list per message index. */
  ai?: Record<number, DraftPoint[]>;
  now?: Date;
};

type Span = { start: number; end: number };
const overlap = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Slots that hold one answer: a later answer replaces an earlier one. */
const RISK_HEAD: Record<Risk, string> = { changes: "Revisions", payment: "Payment terms", support: "Free support" };
// "50% advance", "advance de denge": the client agreeing to pay part before work starts.
const PAY_TERMS =
  /\b\d{1,3}\s*%\s*(?:advance|upfront|in advance|pehle)\b(?:[^.!?\n]{0,40}?\b\d{1,3}\s*%\s*(?:at|on|after|midway|launch|delivery|baad)[^.!?\n,]{0,20})?|\b(?:advance|upfront)\s+(?:is\s+|of\s+)?(?:fine|ok|okay|chalega|theek\s+hai|de\s+(?:denge|dunga|dungi|doonga))\b|\bhalf\s+(?:now|upfront|in\s+advance|advance)\b|\d{1,3}\s*%\s*एडवांस|एडवांस (?:दे देंगे|ठीक है|चलेगा)/gi;
const DISCUSS = /\bdiscuss|\bbaat\s+kar|बात कर/i;
const SINGLE = new Set<SlotId>(["scope", "budget", "deadline", "platform", "content", "goal", "audience", "revisions", "acceptance", "style"]);

const NEG_AFTER = new Set(L.NEGATION_AFTER.map((p) => p.keys.join(" ")));
const SMALL = L.SMALL;
const HEAVY = compile(L.HEAVY.map(([t]) => t));
const HEAVY_W = new Map(L.HEAVY.map(([t, w]) => [compile([t])[0].keys.join(" "), w]));
const REQUEST_WORDS = /\b(need|needs|want|wants|chahiye|build|make|design|create|banana|banwana|banani|develop|redo|redesign|website|app|logo|store|shop)\b|चाहिए|वेबसाइट|ऐप/i;

// The job's size needs a number or a count; a deadline needs a time word.
const SIZE_WORDS = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|single|few|couple|ek|do|teen|char|paanch|chhe|saat|aath)\b|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|दस/i;
const TIME_WORDS = /\d|\b(?:today|tonight|tomorrow|day|days|week|weeks|weekend|month|months|year|asap|urgent|soon|quick|quickly|fast|deadline|launch|before|after|by|until|till|end|jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*|monday|tuesday|wednesday|thursday|friday|saturday|sunday|diwali|holi|eid|christmas|navratri|ganesh\w*|aaj|kal|parso|hafte|hafta|mahine|mahina|din|saal|jaldi|turant|pehle|tak|baad)\b|आज|कल|हफ़्ते|हफ्ते|महीने|दिन|साल|तक|पहले|जल्दी|दिवाली|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर/i;
const GOAL_WORDS = /\b(?:to|so that|so we|taaki|in order|more|increase|grow|sell|selling|leads?|enquir\w*|bookings?|attract|reach|awareness|showcase|trust|bech\w*|badhana|zyada)\b|बढ़|ज़्यादा|ताकि/i;
const SAME = /^(?:same|wahi|vahi|as before|as discussed|unchanged|no change)\b|\bsame (?:budget|date|deadline|pages?)\b|\b(?:budget|date) (?:same|wahi)\b/i;

const HAVE = /(?:\b(?:already (?:have|got)|we have|i have|have (?:our|my) own|existing|hamare paas|humare paas|hamara|humara|mere paas|apna|hai already)\b|हमारे पास|हमारा|मेरे पास|मेरा अपना)[^,;.!?।\n]*$/i;
// "logo pehle se hai", "logo हमारे पास पहले से है": said after the thing.
const HAVE_AFTER = /^\s*(?:(?:and\s+\w+\s+)?(?:is|are)\s+(?:ready|done|finalised|finalized|already made)\b|(?:already|pehle se|pahle se|पहले से)\s*(?:hi\s*)?(?:hai|he|hain|bana hua|ready|है|हैं|बना हुआ)|(?:hai|है)\s+(?:hamare|humare|mere|हमारे|मेरे)\s*(?:paas|पास)|(?:hamare|humare|mere|apne)\s+(?:paas|pass|pas)\s+(?:pehle se\s+|already\s+)?(?:hai|hain|he)\b|(?:we|i)\s+already\s+have\b|(?:हमारे|मेरे)\s+पास\s+(?:पहले से\s+)?(?:है|हैं))/i;
const OWNED = /\balready (?:have|got)\b|\balready hai\b|\b(?:our|my)\s+(?:\w+\s+){0,3}(?:is|are)\s+(?:ready|done|finalised|finalized|already made)\b|\bpehle se\b|\bpahle se\b|पहले से|\bhamare paas\b|\bhumare paas\b|हमारे पास|\bwe have\b|\bexisting\b/i;
// A laugh or an eye-roll next to a number or a date: it may not be meant.
const JOKE = /😂|🤣|😜|🙄|😝|\b(?:lol|lmao|rofl|haha+|hehe+|jk|just kidding|kidding|mazak|mazaak|as if|yeah right)\b|मज़ाक|मजाक|^\s*haan haan\b/i;
// A short yes or no from the client, right after a question of yours in a chat.
const SHORT_YES = /^(?:ok(?:ay)?|k|yes|yeah|yep|sure|done|fine|haan|han|ha|haan ji|ji|ji haan|bilkul|theek hai|thik hai|thik h|chalega|kar do|karo|add karo|add kar do|daal do|please do|go ahead|हाँ|हां|जी|जी हाँ|ठीक है|चलेगा|बिल्कुल|कर दो)(?=$|[\s,.!👍🙏])/i;
const SHORT_NO = /^(?:no|nope|nah|not needed|not now|skip(?: it)?|nahi|nahin|na|mat karo|rehne do|zarurat nahi|nahi chahiye|नहीं|ना|रहने दो|नहीं चाहिए|ज़रूरत नहीं)(?=$|[\s,.!🙏])/i;
const SPEAKER_PREFIX = /^\s*(?:\[[^\]\n]{1,24}\]\s*|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s*\d{1,2}[:.]\d{2}\s*(?:[ap]\.?m\.?)?\s*[-–]\s*)?[^:\n\d][^:\n]{0,28}?:\s+/i;

const QUESTION_START = /^\s*(should|do|does|is|are|shall|would it|kya|will it|can we|could we|do you think)\b/i;

function typeOf(text: string): ProjectType {
  const t = detectProjectType(text).type;
  if (t !== "other") return t;
  if (/वेबसाइट/.test(text)) return "website";
  if (/ऐप/.test(text)) return "app";
  if (/लोगो/.test(text)) return "branding";
  return "other";
}

function slotFromWords(s: string): SlotId | null {
  const t = s.toLowerCase();
  if (/\b(pages?|screens?|size|sections?)\b|पेज/.test(t)) return "scope";
  if (/\b(budget|price|cost|rate|paise|charges?)\b|बजट/.test(t)) return "budget";
  if (/\b(design|look|colou?rs?|style|theme|font)\b/.test(t)) return "style";
  if (/\b(date|deadline|when|time|launch|live)\b/.test(t)) return "deadline";
  if (/\b(phones?|android|ios|domain|hosting|platform)\b/.test(t)) return "platform";
  if (/\b(photos?|content|text|copy)\b/.test(t)) return "content";
  return "features";
}

export function reviewThread(input: ReviewInput): ThreadReview {
  const now = input.now ?? new Date();
  let n = 0;
  const id = (p: string) => `${p}${++n}`;

  const messages: Message[] = [];
  let masked = 0;
  for (const [i, m] of input.messages.entries()) {
    const r = mask(m.text);
    masked += r.count;
    messages.push({ id: `m${i}`, role: m.role, text: r.text });
  }
  const texts = messages.map((m) => m.text);
  // "Logo already hai" doesn't make it a logo job.
  const all = texts.join("\n");
  const withoutOwned = all
    .split(/(?<=[.,;!?।\n])/)
    .filter((c) => !OWNED.test(c))
    .join(" ");
  const ownedType = withoutOwned.length < all.length ? typeOf(withoutOwned) : "other";
  const projectType = input.projectType ?? (ownedType !== "other" ? ownedType : typeOf(all));
  const slotIds = new Set(checklist(projectType).map((s) => s.id));

  const points: Point[] = [];
  const setAside: SetAside[] = [];
  const vague: ThreadReview["vague"] = [];
  const unverified: ThreadReview["unverified"] = [];
  const terms = new Map<string, string>(); // point id → the plain thing it is about
  const smallHits: (Hit & { m: number })[] = [];
  const cheapHits: (Hit & { m: number })[] = [];
  const premiumHits: (Hit & { m: number })[] = [];
  const heavyHits: (Hit & { m: number; w: number })[] = [];
  let asksPrice = false;
  // Conflicts the client already answered with a trade-off.
  const settled = new Set<"time" | "budget">();

  for (const [m, msg] of messages.entries()) {
    const text = msg.text;
    const aside: SetAside[] = [...injections(text), ...otherSpeakers(text)].map((a) => ({ ...a, m }));
    const answered = m > 0 ? answerLines(text, projectType, points) : [];
    for (const a of answered) aside.push({ m, start: a.q.start, end: a.q.end, quote: text.slice(a.q.start, a.q.end), why: "not-client" });
    const header = text.match(/^\s*my answers.*$/im);
    if (answered.length && header) aside.push({ m, start: header.index!, end: header.index! + header[0].length, quote: header[0], why: "not-client" });
    setAside.push(...aside);
    const isAside = (s: Span) => aside.some((a) => overlap(a, s));
    const here = () => points.filter((p) => p.m === m);
    const active = () => here().filter((p) => !p.replacedBy);

    const add = (p: Omit<Point, "id" | "m"> & { term?: string }) => {
      const { term, ...rest } = p;
      const point: Point = { id: id("p"), m, ...rest };
      points.push(point);
      terms.set(point.id, (term ?? p.quote).toLowerCase().trim());
      return point;
    };

    // 1. Facts from rules, and the answers from an answer link.
    for (const a of answered) {
      const ans = text.slice(a.a.start, a.a.end);
      if (a.trade) {
        const t = TRADE_SAYS[a.trade];
        const p = add({ status: "unclear", slot: t.slot, category: "other", text: t.text, quote: ans, ...a.a, reason: t.text, note: "trade-off", source: "rules" });
        if (t.replaces && a.ref) a.ref.replacedBy = p.id;
        if (a.trade === "phase") settled.add("time");
        if (a.trade === "cut") settled.add("budget");
        continue;
      }
      const label = a.slot ? slotDef(projectType, a.slot).label : "Answer";
      if (a.ref?.note === "risk") {
        const talk = DISCUSS.test(ans);
        const head = a.ref.text.split(":")[0];
        const p = add({
          status: talk ? "unclear" : "confirmed",
          slot: a.ref.slot,
          category: a.ref.category,
          text: `${head}: ${ans}`,
          quote: ans,
          ...a.a,
          note: talk ? "to discuss" : "terms",
          reason: talk ? "The client wants to talk this through. Agree it before you start." : undefined,
          source: "rules",
        });
        // One answer settles every remark of the same kind ("no advance", "pay once it's live").
        for (const e of points.filter((x) => x.m < m && !x.replacedBy && x.note === "risk" && x.text.startsWith(`${head}:`))) e.replacedBy = p.id;
        continue;
      }
      if (a.verdict && a.ref) {
        const p = add({
          status: a.verdict === "yes" ? "confirmed" : "excluded",
          slot: a.ref.slot,
          category: a.ref.category,
          text: a.verdict === "yes" ? `Agreed: ${a.ref.quote}` : `Not now: ${a.ref.quote}`,
          quote: ans,
          ...a.a,
          reason: a.verdict === "no" ? "The client said to leave this for later." : undefined,
          source: "rules",
          term: a.ref.quote,
        });
        a.ref.replacedBy = p.id;
        continue;
      }
      const p = add({ status: "confirmed", slot: a.slot, category: "other", text: `${label}: ${ans}`, quote: ans, ...a.a, source: "rules" });
      if (a.ref && a.ref.slot !== a.slot) a.ref.replacedBy = p.id;
    }
    for (const f of findFacts(text)) {
      if (isAside(f)) continue;
      if (f.slot && !slotIds.has(f.slot)) continue;
      if (answered.some((a) => overlap(a.a, f) && (a.slot === f.slot || a.verdict))) continue;
      const lead = text.slice(clauseAround(text, f.start, f.end).start, f.start);
      // "We already have a logo" is something the client brings, not work to do.
      if (f.slot === "deliverable" && (HAVE.test(lead) || HAVE_AFTER.test(text.slice(f.end, clauseAround(text, f.start, f.end).end)))) continue;
      add({ status: "confirmed", slot: f.slot, category: f.category, text: f.text, quote: f.quote, start: f.start, end: f.end, source: "rules" });
      // For a store, payment and delivery are the setup question.
      if (projectType === "store" && f.slot === "features" && /payment|upi|\bcod\b|cash on delivery|delivery|razorpay|paytm|phonepe|stripe|paypal|cashfree|instamojo/i.test(f.quote)) {
        add({ status: "confirmed", slot: "platform", category: "constraint", text: `Payments and delivery: ${f.quote}`, quote: f.quote, start: f.start, end: f.end, source: "rules" });
      }
    }

    // "We already have a logo and photos", "logo hamare paas hai": what the client brings answers part of
    // "who provides content" (or, for a domain, the setup).
    for (const g of [
      { slot: "content" as SlotId, re: /\b(?:logo|brand(?:ing)?(?: colou?rs?| guide(?:lines)?)?|colou?rs?|photos?|pictures?|images?|pics|content|text|copy|menu card|product photos)\b|लोगो|फोटो|तस्वीरें/gi },
      { slot: "platform" as SlotId, re: /\b(?:domain(?: name)?|hosting|server)\b|डोमेन|होस्टिंग/gi },
    ]) {
      if (!slotIds.has(g.slot)) continue;
      const byClause = new Map<number, { start: number; end: number; things: string[] }>();
      for (const h of text.matchAll(g.re)) {
        const start = h.index!, end = start + h[0].length;
        if (isAside({ start, end })) continue;
        const c = clauseAround(text, start, end);
        if (!(HAVE.test(text.slice(c.start, start)) || HAVE_AFTER.test(text.slice(end, c.end)))) continue;
        const e = byClause.get(c.start) ?? { start: c.start, end: c.end, things: [] };
        if (!e.things.some((t) => t.toLowerCase() === h[0].toLowerCase())) e.things.push(h[0]);
        byClause.set(c.start, e);
      }
      for (const c of byClause.values()) {
        const quote = text.slice(c.start, c.end).trim();
        if (!quote || here().some((p) => overlap(p, c))) continue;
        // A logo alone still leaves the text and photos to settle.
        const brandOnly = g.slot === "content" && c.things.every((t) => /^(?:logo|brand|colou?r|लोगो)/i.test(t));
        add({
          status: brandOnly ? "unclear" : "confirmed",
          slot: g.slot,
          category: "other",
          text: `Client already has: ${c.things.join(", ")}`,
          quote,
          start: c.start,
          end: c.start + quote.length,
          note: "client has",
          ...(brandOnly ? { reason: "The client has the brand. Ask who provides the text and photos." } : {}),
          source: "rules",
        });
      }
    }

    // "Wix or Squarespace", "React ya Flutter": a choice still to make, not two decisions.
    const setup = active().filter((p) => p.slot === "platform" && p.status === "confirmed" && p.source === "rules").sort((a, b) => a.start - b.start);
    for (const [i, a] of setup.entries()) {
      const b = setup[i + 1];
      if (!b || !/^\s*(?:or|ya|या)\s*$/i.test(text.slice(a.end, b.start))) continue;
      for (const p of [a, b]) {
        p.status = "unclear";
        p.reason = `Two options, "${a.quote}" or "${b.quote}". Ask which one, or suggest one.`;
      }
    }

    // 1b. In a chat, "ok" or "nahi" right after your own question answers it:
    //   Me: Should I add online booking?   Client: ok
    for (const a of aside.filter((x) => x.why === "not-client" && /\?\s*$/.test(x.quote))) {
      const next = aside.filter((x) => x.start > a.end).sort((x, y) => x.start - y.start)[0];
      const gap = text.slice(a.end, next ? next.start : text.length);
      const lineAt = gap.search(/\S/);
      if (lineAt === -1) continue;
      const rawLine = gap.slice(lineAt).split("\n")[0];
      const prefix = rawLine.match(SPEAKER_PREFIX)?.[0] ?? "";
      const body = rawLine.slice(prefix.length);
      const yes = body.match(SHORT_YES);
      const no = body.match(SHORT_NO);
      const word = (no ?? yes)?.[0];
      if (!word || body.trim().length > 60) continue;
      const start = a.end + lineAt + prefix.length + body.indexOf(word);
      const span = { start, end: start + word.length };
      const asked = a.quote.trim();
      const things = findFacts(asked).filter((f) => f.slot && f.slot !== "budget" && f.slot !== "deadline" && f.slot !== "scope" && slotIds.has(f.slot));
      for (const f of things) {
        add({
          status: no ? "excluded" : "confirmed",
          slot: f.slot,
          category: f.category,
          text: no ? `Not wanted: ${f.quote}` : f.text,
          quote: word,
          ...span,
          note: "answer in chat",
          reason: `${no ? "No" : "Yes"} to your question "${asked}"`,
          source: "rules",
          term: f.quote,
        });
      }
    }

    // 2. AI suggestions: kept only if the quote is really there.
    for (const d of input.ai?.[m] ?? []) {
      if (!d.quote?.trim()) continue;
      const pos = locateQuote(text, d.quote);
      if (!pos) {
        unverified.push({ m, text: d.text, quote: d.quote });
        continue;
      }
      if (isAside(pos)) continue;
      const slot = d.slot && slotIds.has(d.slot) ? d.slot : null;
      const q = text.slice(pos.start, pos.end);
      // "for my gym" says who the client is, not what the work should achieve.
      if (slot === "goal" && !GOAL_WORDS.test(q)) continue;
      // "Need a landing page" is the deliverable, not its size; "call me on …" is not a date.
      if (slot === "scope" && !SIZE_WORDS.test(q)) continue;
      if (slot === "deadline" && !TIME_WORDS.test(q)) continue;
      // A question about price is not a budget.
      if (findPhrases(words(q), L.PRICE_ASK).length) continue;
      if (here().some((p) => overlap(p, pos) && (p.slot === slot || slot === null))) continue;
      // The AI restating a fact under another heading ("website" as the goal) adds nothing.
      if (here().some((p) => p.start <= pos.start && p.end >= pos.end)) continue;
      // Nor does a fact with a word or two around it ("around 80 products" for "80 products").
      if (here().some((p) => p.source === "rules" && pos.start <= p.start && pos.end >= p.end && pos.end - pos.start - (p.end - p.start) <= 12)) continue;
      // A longer quote wrapped around a fact the rules already found ("ek website chahiye apne gym ke liye")
      // repeats that fact under another heading.
      if (slot === "audience" && !/\d/.test(q) && here().some((p) => p.status === "confirmed" && p.slot === "deliverable" && pos.start <= p.start && pos.end >= p.end)) continue;
      add({
        status: d.status === "unclear" || d.status === "excluded" || d.status === "optional" ? d.status : "confirmed",
        slot,
        category: d.category,
        text: d.text,
        quote: text.slice(pos.start, pos.end),
        ...pos,
        reason: d.reason,
        source: "ai",
      });
    }

    const ws = words(text);
    const hits = (list: Parameters<typeof findPhrases>[1]) => findPhrases(ws, list).filter((h) => !isAside(h));
    const traps = hits(L.NEGATION_TRAPS);
    const clause = (s: Span) => clauseAround(text, s.start, s.end);
    const sameClause = (a: Span, b: Span) => {
      const c = clause(a);
      return b.start >= c.start && b.end <= c.end;
    };

    // 3. "Not wanted". Hinglish and Hindi put the "no" after the thing.
    const negs = hits(L.NEGATION).filter((c) => !traps.some((t) => overlap(t, c) && t.start <= c.start));
    for (const [ci, c] of negs.entries()) {
      const key = compile([c.term])[0].keys.join(" ");
      const after = NEG_AFTER.has(key);
      const cl = clause(c);
      // Points whose quote already holds the "no" (the AI quoted "payment ki zarurat nahi").
      const holding = active().filter((p) => p.status === "confirmed" && p.slot !== "budget" && p.start <= c.start && p.end >= c.end);
      let targets: Point[];
      if (after) {
        targets = active().filter((p) => p.status === "confirmed" && p.slot !== "budget" && p.start >= cl.start && p.end <= c.start && c.start - p.end <= 25);
      } else {
        const stop = Math.min(cl.end, ...negs.slice(ci + 1).map((x) => x.start));
        targets = active().filter((p) => p.status === "confirmed" && p.slot !== "budget" && p.slot !== "deliverable" && p.start >= c.end && p.end <= stop + 1);
      }
      targets = [...holding, ...targets.filter((p) => !holding.includes(p))];
      // Someone (the AI) already marked this "no": the thing itself still has to change.
      const already = active().some((p) => p.status === "excluded" && p.start <= c.start && p.end >= c.end);
      if (targets.length) {
        for (const p of targets) {
          const s = Math.min(p.start, c.start);
          const e = Math.max(p.end, c.end);
          p.status = "excluded";
          p.text = `Not wanted: ${p.quote}`;
          p.quote = text.slice(s, e);
          p.start = s;
          p.end = e;
          p.reason = "The client said they don't want this.";
        }
      } else if (!already) {
        const s = after ? cl.start : c.start;
        const e = after ? c.end : cl.end;
        const thing = after ? text.slice(cl.start, c.start).trim() : text.slice(c.end, cl.end).trim();
        if (thing.length < 3 || /^(?:problem|issue|worries|rush|later)$/i.test(thing)) continue;
        // "Not salesy", "not look homemade", "not like a big chain": how it should feel, not a thing left out.
        if (/^(?:look|looking|be(?!\s+able)|feel|sound|seem)\b|^(?:like|too|very|so)\s|^(?:salesy|boring|cluttered|childish|corporate|flashy|loud|dull|cheap|tacky|fancy|drag|over the top|homemade)\b/i.test(thing)) continue;
        add({ status: "excluded", slot: "features", category: "feature", text: `Not wanted: ${thing}`, quote: text.slice(s, e), start: s, end: e, reason: "The client said they don't want this.", source: "rules", term: thing });
      }
    }

    // An AI point inside a "no" the rules found is about the same "no".
    for (const x of here().filter((p) => p.status === "excluded")) {
      for (const a of here().filter((p) => p.source === "ai" && p.status !== "excluded" && p.start >= x.start && p.end <= x.end)) {
        points.splice(points.indexOf(a), 1);
      }
    }
    // One "no" is one point, even when the AI filed it twice under different headings.
    for (const x of here().filter((p) => p.status === "excluded")) {
      if (!points.includes(x)) continue;
      for (const d of here().filter((p) => p !== x && p.status === "excluded" && !p.replacedBy && p.start >= x.start && p.end <= x.end)) {
        points.splice(points.indexOf(d), 1);
      }
    }

    // 4. Wishes: "if possible", "ho to accha", "maybe later".
    const wishCues: Span[] = [
      ...hits(L.WISH),
      ...scanVague(text).filter((h) => h.kind === "optional" && !isAside(h)),
    ].sort((a, b) => a.start - b.start);
    const usedWish: Span[] = [];
    for (const w of wishCues) {
      if (usedWish.some((u) => overlap(u, w))) continue;
      usedWish.push(w);
      const cands = active().filter((p) => p.status === "confirmed" && p.slot !== "budget");
      const afterP = cands.filter((p) => p.start >= w.end && p.start - w.end <= 14 && !/[,;.:!?।\n]/.test(text.slice(w.end, p.start))).sort((a, b) => a.start - b.start)[0];
      const beforeP = cands
        .filter((p) => p.end <= w.start && w.start - p.end <= 30 && !/[,;.:!?।\n]|\band\b|\baur\b|और/i.test(text.slice(p.end, w.start)))
        .sort((a, b) => b.end - a.end)[0];
      const p = afterP ?? beforeP;
      const cue = text.slice(w.start, w.end);
      if (p) {
        if (p.slot === "deadline") {
          p.status = "unclear";
          p.reason = `A soft date ("${cue}"). Ask if it is a firm deadline.`;
        } else {
          p.status = "optional";
          p.reason = `Said with "${cue}", so it is a wish, not agreed.`;
        }
      } else {
        const cl = clause(w);
        const q = text.slice(cl.start, cl.end).trim();
        if (q.length < cue.length + 3) continue;
        add({ status: "optional", slot: "features", category: "feature", text: `Maybe: ${q}`, quote: q, start: cl.start, end: cl.start + q.length, reason: `Said with "${cue}", so it is a wish, not agreed.`, source: "rules" });
      }
    }

    // 5. The client isn't sure, or hands the decision back.
    const unsure = (cues: Hit[], why: (cue: string) => string, defer: boolean) => {
      for (const u of cues) {
        const cl = clause(u);
        const inside = active().filter((p) => p.status === "confirmed" && p.start >= cl.start && p.end <= cl.end);
        for (const p of inside) {
          p.status = "unclear";
          p.reason = why(u.term);
        }
        if (!inside.length || defer) {
          const q = text.slice(cl.start, cl.end).trim();
          if (q.length < 3) continue;
          if (here().some((p) => p.start === cl.start && p.status === "unclear")) continue;
          const slot = defer ? slotFromWords(q) : slotFromWords(q);
          add({ status: "unclear", slot: defer && slot === "features" ? null : slot, category: "other", text: defer ? `Left to you: "${q}"` : `Not decided: ${q}`, quote: q, start: cl.start, end: cl.start + q.length, reason: why(u.term), source: "rules" });
        }
      }
    };
    unsure(hits(L.UNSURE), () => "The client isn't sure yet.", false);
    unsure(hits(L.DEFERS), () => "The client left this to you. Write down what you will do so they can agree to it.", true);

    // 6. Questions the client asked.
    if (hits(L.PRICE_ASK).length) asksPrice = true;
    for (const s of sentences(text)) {
      const sent = text.slice(s.start, s.end);
      if (!sent.trim().endsWith("?") || isAside(s)) continue;
      if (findPhrases(words(sent), L.PRICE_ASK).length) continue;
      // "Hosting?" on its own is a question too.
      if (!QUESTION_START.test(sent) && sent.replace(/[?\s]+$/, "").split(/\s+/).length > 3) continue;
      const inside = active().filter((p) => p.status === "confirmed" && p.start >= s.start && p.end <= s.end);
      for (const p of inside) {
        p.status = "unclear";
        p.note = "client asked";
        p.reason = "The client asked about this, so it isn't decided.";
      }
      if (!inside.length) {
        add({ status: "unclear", slot: slotFromWords(sent), category: "other", text: `Client asked: ${sent}`, quote: sent, start: s.start, end: s.end, note: "client asked", reason: "The client asked about this, so it isn't decided.", source: "rules" });
      }
    }

    // 7. Vague words.
    const vagueHere: (VagueHit & { m: number })[] = [];
    const pushVague = (h: VagueHit) => {
      if (isAside(h)) return;
      // A risky term wins over a vague word inside it.
      if (h.kind === "risky") for (const v of vagueHere.filter((x) => overlap(x, h))) vagueHere.splice(vagueHere.indexOf(v), 1);
      if (vagueHere.some((v) => overlap(v, h))) return;
      vagueHere.push({ ...h, m });
    };
    const phraseVague = (groups: typeof L.VAGUE_HI) => {
      for (const g of groups) for (const h of hits(compile(g.terms))) pushVague({ term: text.slice(h.start, h.end), kind: g.kind as VagueKind, start: h.start, end: h.end, slot: g.slot, why: g.why });
    };
    phraseVague(L.VAGUE_EN_EXTRA);
    phraseVague(L.VAGUE_HI);
    for (const r of text.matchAll(L.REFERENCE_HI)) {
      pushVague({ term: r[0], kind: "reference", start: r.index!, end: r.index! + r[0].length, slot: "features", why: "Big products do hundreds of things. Which parts does the client actually mean?" });
    }
    for (const h of scanVague(text)) {
      if (h.kind === "optional") continue;
      // "I'll reply soon" is about the chat, not the project.
      if (h.kind === "time" && /\b(?:reply|respond|revert|get back|talk|call|speak|update you|confirm|let you know|message)\w*(?:\s+\w+){0,2}\s*$/i.test(text.slice(Math.max(0, h.start - 30), h.start))) continue;
      pushVague(h);
    }
    vagueHere.sort((a, b) => a.start - b.start);
    for (const h of vagueHere) {
      if (h.kind === "risky") {
        // "Payment after launch" is not the feature "payment", and "no advance" is not a thing they don't want.
        for (const p of active().filter((x) => overlap(x, h) && x.slot !== "deliverable")) points.splice(points.indexOf(p), 1);
        const slot = h.slot && slotIds.has(h.slot) ? h.slot : null;
        add({ status: "unclear", slot, category: h.risk === "payment" ? "budget" : "other", text: `${RISK_HEAD[h.risk!]}: ${h.term}`, quote: h.term, start: h.start, end: h.end, reason: h.why, note: "risk", source: "rules" });
        continue;
      }
      // The AI filing a vague remark as settled ("Modern design like Zomato"): the rules' own points ask about it.
      for (const p of active().filter((x) => x.source === "ai" && x.status === "confirmed" && x.slot === h.slot && overlap(x, h))) points.splice(points.indexOf(p), 1);
      // "blog etc" keeps the blog; the "etc" gets its own question.
      const near = active().filter(
        (p) => p.status === "confirmed" && p.slot === h.slot && h.kind !== "open-ended" && sameClause(h, p) && (overlap(p, h) || Math.min(Math.abs(p.start - h.end), Math.abs(h.start - p.end)) <= 20),
      );
      for (const p of near) {
        p.status = "unclear";
        p.reason = `"${h.term}": ${h.why}`;
      }
      const same = here().find((p) => p.status === "unclear" && overlap(p, h));
      if (same) {
        if (!same.slot && h.slot && slotIds.has(h.slot)) same.slot = h.slot;
        continue;
      }
      add({ status: "unclear", slot: h.slot && slotIds.has(h.slot) ? h.slot : null, category: h.slot === "deadline" ? "date" : h.slot === "budget" ? "budget" : h.slot === "style" ? "style" : "other", text: vagueLabel(h), quote: h.term, start: h.start, end: h.end, reason: h.why, source: "rules" });
    }
    vague.push(...vagueHere);

    for (const t of text.matchAll(PAY_TERMS)) {
      const span = { start: t.index!, end: t.index! + t[0].length };
      if (isAside(span) || here().some((p) => overlap(p, span))) continue;
      const p = add({ status: "confirmed", slot: null, category: "budget", text: `${RISK_HEAD.payment}: ${t[0]}`, quote: t[0], ...span, note: "terms", source: "rules" });
      for (const e of points.filter((x) => x.m < m && !x.replacedBy && x.note === "risk" && x.text.startsWith(RISK_HEAD.payment))) replace(e, p);
    }

    // 7b. Said as a joke: "haan haan, sab 5k mein ho jayega 😂", "by tomorrow lol".
    for (const sn of sentences(text)) {
      const sent = text.slice(sn.start, sn.end);
      if (isAside(sn) || !JOKE.test(sent)) continue;
      const cue = sent.match(JOKE)![0].trim();
      for (const p of active().filter((x) => x.status === "confirmed" && x.slot !== "deliverable" && x.start >= sn.start && x.end <= sn.end)) {
        p.status = "unclear";
        p.reason = `Said with "${cue}", so it may not be meant seriously. Check before you count on it.`;
      }
    }

    // 8. Self-corrections inside one message: "Actually, one page. Max 10k."
    for (const c of hits(L.CORRECTION)) {
      const later = active().filter((p) => p.start >= c.start && p.slot && (SINGLE.has(p.slot) || p.slot === "deliverable"));
      for (const l of later) {
        for (const e of active().filter((p) => p.end <= c.start && p.slot === l.slot && p.id !== l.id)) {
          replace(e, l);
          if (e.slot === "scope") {
            const s = sentences(text).find((x) => e.start >= x.start && e.start < x.end);
            if (s) for (const f of active().filter((p) => p.slot === "features" && p.start >= s.start && p.end <= s.end && p.status === "confirmed")) replace(f, l);
          }
        }
      }
    }

    // Words used by the conflict checks.
    const live = (h: Span) => !active().some((p) => (p.status === "excluded" || p.status === "optional") && overlap(p, h)) && !here().some((p) => p.replacedBy && overlap(p, h));
    for (const h of hits(SMALL)) smallHits.push({ ...h, m });
    for (const h of hits(L.CHEAP)) cheapHits.push({ ...h, m });
    for (const h of hits(L.PREMIUM)) premiumHits.push({ ...h, m });
    for (const h of hits(HEAVY)) {
      if (!live(h) || here().some((p) => p.note === "client asked" && overlap(p, h))) continue;
      heavyHits.push({ ...h, m, w: HEAVY_W.get(compile([h.term])[0].keys.join(" ")) ?? 1 });
    }
  }

  function replace(old: Point, by: Point) {
    if (old.replacedBy || old.id === by.id) return;
    old.replacedBy = by.id;
  }

  // 9. Later messages replace earlier answers to the same question, and a
  // later "no" replaces an earlier "yes" for the same thing.
  const activeAll = () => points.filter((p) => !p.replacedBy);
  for (const p of points) {
    if (p.m === 0 || p.replacedBy || !p.slot || SAME.test(p.quote.trim())) continue;
    if (SINGLE.has(p.slot) && p.status !== "optional" && p.status !== "excluded") {
      // A vague later answer doesn't undo a clear earlier one.
      for (const e of activeAll()) if (e.m < p.m && e.slot === p.slot && (p.status === "confirmed" || e.status !== "confirmed")) replace(e, p);
    }
  }
  // A vague word in a later message doesn't reopen a decision that is already clear.
  for (const p of [...points]) {
    if (p.m === 0 || p.replacedBy || p.status !== "unclear" || p.source !== "rules" || p.note || !p.slot) continue;
    if (p.text.startsWith("Left to you") || p.text.startsWith("Not decided")) continue;
    if (activeAll().some((e) => e.m < p.m && e.slot === p.slot && e.status === "confirmed")) points.splice(points.indexOf(p), 1);
  }
  // A store's payment points follow their twin: when a reply changes how payment works, the old ones go.
  for (const p of points) {
    if (p.replacedBy || p.slot !== "features") continue;
    const twin = points.find((x) => x.m === p.m && x.start === p.start && x.end === p.end && x.slot === "platform" && x.replacedBy);
    if (twin) p.replacedBy = twin.replacedBy;
  }
  for (const p of points.filter((x) => x.status === "excluded" && !x.replacedBy)) {
    const t = alias(terms.get(p.id) ?? "");
    for (const e of activeAll()) {
      if (e.id === p.id || e.status === "excluded" || (e.m === p.m && e.start >= p.start)) continue;
      if (e.m > p.m) continue;
      const et = alias(terms.get(e.id) ?? "");
      if (et.length >= 3 && t.length >= 3 && (et === t || t.includes(et) || et.includes(t))) replace(e, p);
    }
  }

  // 9b. Two different figures for one thing in the same message. In a chat
  // the client's later line is the newer word; anywhere else, ask which is right.
  for (const [m, text] of texts.entries()) {
    for (const slot of ["budget", "scope"] as SlotId[]) {
      const val = (p: Point) => (slot === "budget" ? rupees(p.quote) : pageCount(p.quote));
      const ps = activeAll()
        .filter((p) => p.m === m && p.slot === slot && p.status === "confirmed" && val(p) !== null)
        .sort((a, b) => a.start - b.start);
      const vals = ps.map((p) => val(p)!);
      if (new Set(vals).size < 2) continue;
      // "$1500 or ₹1.2 lakh" is one budget in two currencies.
      if (Math.max(...vals) / Math.max(1, Math.min(...vals)) <= 1.2) continue;
      const lineStart = (p: Point) => text.lastIndexOf("\n", p.start);
      const chatLines = ps.every((p) => SPEAKER_PREFIX.test(text.slice(lineStart(p) + 1, p.start + 1))) && new Set(ps.map(lineStart)).size === ps.length;
      if (chatLines) {
        const last = ps.at(-1)!;
        for (const p of ps.slice(0, -1)) replace(p, last);
        last.note = "changed in the chat";
        continue;
      }
      for (const p of ps) {
        p.status = "unclear";
        p.reason = `Two different ${slot === "budget" ? "budgets" : "sizes"} in one message: ${ps.map((x) => `"${x.quote}"`).join(" and ")}. Ask which one is right.`;
      }
    }
  }

  // 10. Things that can't all be true.
  const conflicts: Conflict[] = [];
  const span = (h: { m: number; start: number; end: number }) => ({ m: h.m, start: h.start, end: h.end, quote: texts[h.m].slice(h.start, h.end) });
  const act = activeAll();
  // Payment words are one feature ("payment via UPI" is not two), and a store already includes checkout.
  const PAY = /^(?:payments?|pay online|online payments?|payment gateway|checkout|upi)$/i;
  const liveHeavy = dedupeHeavy(
    heavyHits
      .filter((h) => !points.some((p) => p.replacedBy && p.m === h.m && overlap(p, h)))
      // "Payment after launch" is a term of the deal, not the feature "payment".
      .filter((h) => !act.some((p) => (p.note === "risk" || p.note === "terms") && p.m === h.m && overlap(p, h))).filter((h) => !(projectType === "store" && PAY.test(h.term))),
    (t) => (PAY.test(t) ? "payment" : t),
  );
  let weight = liveHeavy.reduce((a, h) => a + h.w, 0);
  if (projectType === "app") weight += 3;
  if (projectType === "store") weight += 2;
  for (const p of act.filter((x) => x.slot === "scope" && x.status !== "excluded")) {
    const pages = pageCount(p.quote);
    if (pages && pages >= 8) weight += 2;
    const prod = p.quote.match(/(\d+)\s+products?/i);
    if (prod) weight += Number(prod[1]) >= 500 ? 3 : Number(prod[1]) >= 100 ? 2 : 0;
  }
  // Point at a feature rather than the deliverable itself when there is one.
  const DELIVERABLE = /^(?:app|mobile app|online store|e-?commerce)$/i;
  const features = liveHeavy.filter((h) => !DELIVERABLE.test(h.term));
  const heaviest = [...(features.length ? features : liveHeavy)].sort((a, b) => b.w - a.w || a.m - b.m || a.start - b.start)[0];
  const heavyList = liveHeavy.slice(0, 4).map((h) => texts[h.m].slice(h.start, h.end));

  for (const s of mergeAdjacent(smallHits, texts)) {
    if (!heaviest || weight < 4) break;
    if (points.some((p) => p.replacedBy && p.m === s.m && overlap(p, s))) continue;
    // "An app, and a landing page for it": the landing page is a second thing being made, not the size of the first.
    const isDeliverable = (p: Point) => p.status === "confirmed" && p.slot === "deliverable";
    if (act.some((p) => isDeliverable(p) && p.m === s.m && overlap(p, s)) && act.some((p) => isDeliverable(p) && !(p.m === s.m && overlap(p, s)))) continue;
    conflicts.push({ id: id("c"), kind: "count", slot: "scope", text: `Described as "${texts[s.m].slice(s.start, s.end)}", but it includes ${listText(heavyList)}. That is a bigger job.`, a: span(s), b: span(heaviest) });
    break;
  }
  for (const p of act.filter((x) => x.slot === "scope" && x.status !== "excluded")) {
    const pages = pageCount(p.quote);
    if (!pages) continue;
    const text = texts[p.m];
    const colon = text.indexOf(":", p.end);
    if (colon === -1 || colon - p.end > 30 || /[.!?\n]/.test(text.slice(p.end, colon))) continue;
    const endIdx = text.slice(colon + 1).search(/[.!?\n]/);
    const listEnd = endIdx === -1 ? text.length : colon + 1 + endIdx;
    const parts = text.slice(colon + 1, listEnd).split(/,|\band\b|\baur\b|&/i).map((x) => x.trim()).filter(Boolean);
    if (parts.length > pages) {
      const ls = colon + 1 + (text.slice(colon + 1).length - text.slice(colon + 1).trimStart().length);
      conflicts.push({ id: id("c"), kind: "count", slot: "scope", text: `Says ${pages} page${pages > 1 ? "s" : ""} but lists ${parts.length}.`, a: span(p), b: { m: p.m, start: ls, end: listEnd, quote: text.slice(ls, listEnd) } });
    }
  }
  // A new date given in a reply, replacing an earlier one, is the client's answer to "is that enough time?".
  const redated = (p: Point) => p.m > 0 && points.some((e) => e.replacedBy === p.id && e.slot === "deadline");
  for (const p of act.filter((x) => x.slot === "deadline" && x.status !== "excluded" && !settled.has("time") && !redated(x))) {
    const days = daysUntil(p.quote, now);
    if (days === null || !heaviest) continue;
    if ((days <= 3 && weight >= 2) || (days <= 7 && weight >= 4) || (days <= 45 && weight >= 7)) {
      conflicts.push({ id: id("c"), kind: "time", slot: "deadline", text: `"${p.quote}" is very little time for ${listText(heavyList)}.`, a: span(p), b: span(heaviest) });
      break;
    }
  }
  for (const p of act.filter((x) => x.slot === "budget" && x.status !== "excluded" && !settled.has("budget") && !/\bper\b|\ba month\b/i.test(x.quote))) {
    const inr = rupees(p.quote);
    if (inr === null || !heaviest && weight < 3) continue;
    if ((inr < 15000 && weight >= 3) || (inr < 50000 && weight >= 7) || (inr < 150000 && weight >= 12)) {
      const b = heaviest ?? smallHits[0];
      if (!b) continue;
      conflicts.push({ id: id("c"), kind: "budget", slot: "budget", text: `"${p.quote}" is low for ${listText(heavyList.length ? heavyList : ["this much work"])}.`, a: span(p), b: span(b) });
      break;
    }
  }
  if (cheapHits.length && premiumHits.length) {
    const a = cheapHits[0];
    const b = premiumHits[0];
    conflicts.push({ id: id("c"), kind: "pair", slot: "budget", text: `"${texts[a.m].slice(a.start, a.end)}" and "${texts[b.m].slice(b.start, b.end)}" pull in opposite directions.`, a: span(a), b: span(b) });
  }

  // 11. Where each decision stands.
  const slots = slotStates(projectType, points, conflicts);
  const final = activeAll();

  const notARequest =
    !final.some((p) => p.status !== "unclear") && !vague.length && !REQUEST_WORDS.test(texts.join(" "));

  points.sort((a, b) => a.m - b.m || a.start - b.start);
  return {
    messages,
    projectType,
    lang: detectLang(input.messages.map((m) => m.text)),
    points,
    conflicts,
    setAside,
    vague,
    unverified,
    slots,
    questions: [],
    asksPrice,
    notARequest,
    masked,
  };
}

function vagueLabel(h: VagueHit): string {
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
    default:
      return `Vague size or quality: "${h.term}"`;
  }
}

/** Two names for one thing: "COD" and "cash on delivery". */
function alias(t: string) {
  return t.replace(/\bcod\b/g, "cash on delivery").replace(/\bupi payments?\b/g, "upi");
}

function listText(xs: string[]) {
  // Lower case for the sentence, except short names like UPI or OTP.
  const u = [...new Set(xs.map((x) => (/^[A-Z]{2,5}$/.test(x.trim()) ? x.trim() : x.toLowerCase())))];
  return u.length <= 1 ? u.join("") : `${u.slice(0, -1).join(", ")} and ${u.at(-1)}`;
}

function dedupeHeavy<T extends { m: number; start: number; end: number; term: string }>(hs: T[], family: (t: string) => string = (t) => t): T[] {
  const seen = new Set<string>();
  return hs.filter((h) => {
    const k = family(h.term.toLowerCase());
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function mergeAdjacent<T extends { m: number; start: number; end: number }>(hs: T[], texts: string[]): T[] {
  const out: T[] = [];
  for (const h of [...hs].sort((a, b) => a.m - b.m || a.start - b.start)) {
    const last = out.at(-1);
    if (last && last.m === h.m && /^[\s,-]{0,2}$/.test(texts[h.m].slice(last.end, h.start))) last.end = Math.max(last.end, h.end);
    else out.push({ ...h });
  }
  return out;
}

/**
 * Answers copied from our answer page:
 *   1. Which phones should it work on?
 *   Answer: Both
 * Each answer is tied to a decision through the words its question quotes,
 * or through the question's own wording.
 */
const ANSWER = /^\s*(?:answer|jawab|javab|उत्तर)\s*[:：-]\s*(.+?)\s*$/i;
const QLINE = /^\s*\d+[.)]\s+(.+?)\s*$/;
const LATER = /^(?:later|a later phase|leave it out|leave it out for now|baad mein|chhod do|abhi chhod do|बाद में|छोड़ दें|अभी छोड़ दें|no|nahi|नहीं)$/i;
const YES = /^(?:part of this job|include it|abhi chahiye|include karo|अभी चाहिए|शामिल करें|yes|haan|हाँ|yes, firm|haan, pakki|हाँ, पक्की)$/i;
// Answers to "doesn't add up" and "is that firm?" questions: each is a trade-off, not a value.
const TRADE: [RegExp, "moveDate" | "phase" | "budgetUp" | "cut" | "flexible"][] = [
  [/^(?:move the date|date aage kar sakte hain|तारीख आगे कर सकते हैं)$/i, "moveDate"],
  [/^(?:some features later|kuch features baad mein|कुछ फ़ीचर बाद में)$/i, "phase"],
  [/^(?:budget can go up|budget badh sakta hai|बजट बढ़ सकता है)$/i, "budgetUp"],
  [/^(?:cut the scope|kaam kam karo|काम कम करें)$/i, "cut"],
  [/^(?:no, flexible|nahi, thoda aage-peeche chalega|नहीं, थोड़ा आगे-पीछे चलेगा)$/i, "flexible"],
];
type Trade = (typeof TRADE)[number][1];
const TRADE_SAYS: Record<Trade, { slot: SlotId; text: string; replaces: boolean }> = {
  moveDate: { slot: "deadline", text: "The date can move. Agree a new one with the client.", replaces: true },
  flexible: { slot: "deadline", text: "The date is flexible. Agree a target date with the client.", replaces: true },
  phase: { slot: "features", text: "Some features can come in a later phase. Agree which ones.", replaces: false },
  budgetUp: { slot: "budget", text: "The budget can go up. Agree the new figure.", replaces: true },
  cut: { slot: "features", text: "The client is open to less work. Agree what to leave out.", replaces: false },
};

type Answer = { slot: SlotId | null; q: Span; a: Span; ref?: Point; verdict?: "yes" | "no"; trade?: Trade };

function answerLines(text: string, type: ProjectType, earlier: Point[]): Answer[] {
  const out: Answer[] = [];
  const lines = text.split("\n");
  const starts: number[] = [];
  let pos = 0;
  for (const l of lines) {
    starts.push(pos);
    pos += l.length + 1;
  }
  for (let i = 0; i < lines.length; i++) {
    const qm = lines[i].match(QLINE);
    if (!qm) continue;
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    const am = lines[j]?.match(ANSWER);
    if (!am) continue;
    const qText = qm[1];
    const quoted = [...qText.matchAll(/["“]([^"”]{2,80})["”]/g)].map((x) => x[1]);
    const ref = earlier.filter((p) => !p.replacedBy).find((p) => quoted.some((q) => q.toLowerCase() === p.quote.toLowerCase()));
    const slot = ref?.slot ?? slotForQuestion(qText, type);
    const aStart = starts[j] + lines[j].indexOf(am[1]);
    const ans = am[1].trim();
    out.push({
      slot,
      q: { start: starts[i], end: starts[i] + lines[i].length },
      a: { start: aStart, end: aStart + am[1].length },
      ref,
      verdict: ref && LATER.test(ans) ? "no" : ref && YES.test(ans) ? "yes" : undefined,
      trade: TRADE.find(([re]) => re.test(ans))?.[1],
    });
    i = j;
  }
  return out;
}

function slotForQuestion(q: string, type: ProjectType): SlotId | null {
  const t = q.trim().toLowerCase();
  for (const lang of ["en", "hinglish", "hi"] as const) {
    for (const d of checklist(type)) {
      const asks = lang === "en" ? [d.ask.text] : askTexts(lang, type, d.id);
      if (asks.some((a) => a.toLowerCase() === t)) return d.id;
    }
  }
  return slotFromWords(q);
}
