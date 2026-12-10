import type { SlotId, VagueHit, VagueKind } from "./types";

// Words that sound clear but aren't: subjective ("modern"), unmeasurable
// ("simple"), optional ("if possible"), open-ended ("etc"). Each kind gets its
// own explanation, because "modern" and "if possible" need different follow-up questions.

type Entry = { terms: string[]; kind: VagueKind; slot: SlotId | null; why: string };

const ENTRIES: Entry[] = [
  {
    kind: "subjective",
    slot: "style",
    why: "A matter of taste. Ask for examples instead of guessing what they picture.",
    terms: [
      "modern", "nice", "beautiful", "attractive", "clean", "sleek", "professional", "premium", "classy",
      "cool", "stylish", "elegant", "catchy", "eye-catching", "eye catching", "trendy", "fancy", "awesome",
      "amazing", "stunning", "unique", "creative", "good looking", "good-looking", "world-class", "world class",
      "high quality", "high-quality", "attractive looking", "luxurious", "minimal", "minimalistic", "aesthetic",
    ],
  },
  {
    kind: "unmeasurable",
    slot: "scope",
    why: "Can't be measured, so the client and you may picture different sizes of job.",
    terms: [
      "simple", "basic", "easy", "user-friendly", "user friendly", "small", "big", "large", "standard",
      "normal", "proper", "decent", "good", "seo friendly", "seo-friendly", "scalable", "robust", "secure",
      "flexible", "powerful", "advanced", "complete", "full-fledged", "full fledged", "fully functional",
      "dynamic", "interactive", "smooth", "fast loading",
    ],
  },
  {
    kind: "time",
    slot: "deadline",
    why: "No actual date. \"Quickly\" can mean three days to one person and three weeks to another.",
    terms: [
      "asap", "a.s.a.p", "as soon as possible", "quickly", "quick", "urgent", "urgently", "soon", "fast",
      "immediately", "at the earliest", "in no time", "short time", "right away", "real quick",
    ],
  },
  {
    kind: "optional",
    slot: null,
    why: "Soft wording. It isn't clear whether this is a must-have or a nice-to-have.",
    terms: [
      "if possible", "possibly", "maybe", "perhaps", "optional", "optionally", "if needed", "if required",
      "as needed", "in case", "preferably", "ideally", "would be nice", "nice to have", "kind of", "sort of",
      "something like", "if you can", "if time permits", "later on", "maybe later", "can be added later",
    ],
  },
  {
    kind: "open-ended",
    slot: "features",
    why: "Open-ended. The list could keep growing without anyone agreeing to it.",
    terms: [
      "etc", "etc.", "and so on", "and more", "and other things", "other features", "whatever is needed",
      "everything", "all features", "all the features", "anything else", "all the usual", "the usual stuff",
      "and all", "n all",
    ],
  },
  {
    kind: "budget",
    slot: "budget",
    why: "No number. \"Affordable\" means very different amounts to different clients.",
    terms: [
      "cheap", "affordable", "low budget", "reasonable", "budget-friendly", "budget friendly",
      "not too expensive", "flexible budget", "budget is flexible", "best price", "minimum cost", "low cost",
    ],
  },
];

const BRANDS =
  "amazon|flipkart|zomato|swiggy|uber|ola|airbnb|apple|google|instagram|facebook|netflix|myntra|nykaa|zepto|blinkit|paytm|phonepe|spotify|youtube|linkedin|airtel|jio|byju'?s|unacademy|cred|meesho|stripe|notion|canva";

// "like Amazon" / "similar to Zomato" says a lot without saying what exactly.
const REFERENCE = new RegExp(`\\b(?:like|similar to|same as|something like)\\s+(?:${BRANDS})\\b`, "gi");

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PATTERNS = ENTRIES.flatMap((e) =>
  e.terms.map((t) => ({
    entry: e,
    // Word boundaries on both sides so "small" doesn't fire inside "smaller" edge cases.
    re: new RegExp(`(?<![\\w-])${escape(t)}(?![\\w-])`, "gi"),
  })),
);

export function scanVague(text: string): VagueHit[] {
  const hits: VagueHit[] = [];
  for (const { entry, re } of PATTERNS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      hits.push({ term: m[0], kind: entry.kind, start: m.index, end: m.index + m[0].length, slot: entry.slot, why: entry.why });
    }
  }
  REFERENCE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = REFERENCE.exec(text))) {
    hits.push({
      term: m[0],
      kind: "reference",
      start: m.index,
      end: m.index + m[0].length,
      slot: "features",
      why: "Big products do hundreds of things. Which parts of it does the client actually mean?",
    });
  }
  // Keep the longest match when two overlap ("as soon as possible" over "soon").
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const kept: VagueHit[] = [];
  for (const h of hits) {
    const last = kept[kept.length - 1];
    if (last && h.start < last.end) continue;
    kept.push(h);
  }
  return kept.filter((h) => !falsePositive(text, h));
}

// A few words are only vague in some sentences.
function falsePositive(text: string, h: VagueHit): boolean {
  const before = text.slice(Math.max(0, h.start - 12), h.start).toLowerCase();
  const after = text.slice(h.end, h.end + 14).toLowerCase();
  const t = h.term.toLowerCase();
  if (t === "good" && /^\s*(morning|evening|afternoon|day)/.test(after)) return true;
  if ((t === "secure" || t === "fast") && /\b(payments?|checkout)\s*$/.test(before)) return false;
  if (t === "standard" && /^\s*(delivery|shipping)/.test(after)) return false;
  // Size words only count when they describe the job, not the client ("small CA firm").
  if (["small", "big", "large"].includes(t) && !/^\s*(?:\w+\s)?(website|site|web ?app|app|project|store|shop|logo|change|changes|task|page|feature)s?\b/.test(after)) return true;
  if (t === "soon" && /\b(as)\s*$/.test(before)) return false;
  if (t === "quick" && /^\s*(question|call|chat|reply)/.test(after)) return true;
  if (t === "fast" && /^\s*(food)/.test(after)) return true;
  if (t === "simple" && /^\s*(question)/.test(after)) return true;
  return false;
}
