import type { Risk, SlotId, VagueHit, VagueKind } from "./types";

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
      "no budget", "no fixed budget", "budget not fixed", "budget is tight", "tight budget", "can't pay much", "cannot pay much",
    ],
  },
];

export const BRANDS =
  "amazon|flipkart|zomato|swiggy|uber|ola|rapido|airbnb|oyo|makemytrip|bookmyshow|apple|google|instagram|facebook|netflix|hotstar|myntra|ajio|nykaa|lenskart|zepto|blinkit|bigbasket|dunzo|licious|paytm|phonepe|zerodha|groww|spotify|youtube|linkedin|naukri|justdial|indiamart|olx|quikr|practo|urban ?company|urbanclap|byju'?s|unacademy|udemy|coursera|duolingo|cred|meesho|stripe|notion|canva|calendly|shopify|magicbricks|99acres|housing\\.com|cult\\.?fit|dominos|starbucks";

// "like Amazon" / "similar to Zomato" says a lot without saying what exactly.
const REFERENCE = new RegExp(`\\b(?:like|similar to|same as|something like)\\s+(?:${BRANDS})\\b`, "gi");

// Terms that leave the freelancer carrying the risk: work with no limit, or money only at the end.
const PAID_WHEN =
  "(?:the\\s+)?(?:launch|go-?live|completion|final\\s+delivery|it\\s+(?:goes|is)\\s+live|going\\s+live|you\\s+deliver|everything\\s+is\\s+(?:done|ready)|i(?:'m|\\s+am)\\s+(?:happy|satisfied)|(?:the\\s+)?(?:work|project|site|website|app|job|logo|design)\\s+is\\s+(?:done|complete|completed|finished|live|delivered|ready))";
export const RISKY: { risk: Risk; slot: SlotId | null; why: string; re: RegExp }[] = [
  {
    risk: "changes",
    slot: "revisions",
    why: "No limit on changes. Agree a number of revision rounds, and a rate for extra ones, before you start.",
    re: new RegExp(
      [
        "\\b(?:unlimited|endless|infinite|any\\s+number\\s+of)\\s+(?:free\\s+)?(?:rounds?\\s+of\\s+)?(?:revisions?|changes|edits|corrections|iterations)\\b",
        "\\b(?:free\\s+)?(?:changes|revisions|edits|corrections)\\s+(?:anytime|any\\s+time|whenever\\s+(?:i|we)\\s+(?:want|need|ask))(?:\\s+(?:for\\s+)?free)?",
        "\\b(?:till|until|untill|unless)\\s+(?:i|we)\\s*(?:am|'m|are|'re|feel)?\\s+(?:fully\\s+|completely\\s+|totally\\s+|100%\\s+)?(?:satisfied|happy)\\b",
        "\\bjab\\s+tak\\s+(?:(?:mujhe|hume|humein|hamein|hum)\\s+)?(?:pasand|satisfied|satisfy|perfect|happy)\\s+(?:na|nahi|nhi|naa)\\s+(?:aa\\s+jaye|aaye|aye|ho\\s+jaye|ho|hoon|hu|lage)\\b",
        "\\bjitne\\s+(?:bhi\\s+)?(?:changes|revisions?|badlav)\\s+(?:chahe|chahu|chahun|chahiye|bolu|bolun|bolenge)\\b",
        "\\b(?:changes|revisions)\\s+(?:ki\\s+)?koi\\s+limit\\s+(?:nahi|nhi|nahin)\\b",
        "जब तक (?:मुझे |हमें )?(?:पसंद|संतुष्ट) न(?:हीं)? (?:आए|आये|हो|लगे)",
        "(?:अनलिमिटेड|असीमित|जितने चाहें) (?:बदलाव|चेंज|रिविज़न)",
      ].join("|"),
      "gi",
    ),
  },
  {
    risk: "payment",
    slot: null,
    why: "All the money comes at the end, so you carry the risk. Agree an advance before you start.",
    re: new RegExp(
      [
        `\\b(?:(?:full|entire|whole|complete)\\s+)?(?:payment|pay|money|amount|fees?)\\s+(?:will\\s+be\\s+|would\\s+be\\s+|is\\s+|only\\s+)?(?:made\\s+|done\\s+|given\\s+|paid\\s+|released\\s+)?(?:only\\s+)?(?:after|once|post|on)\\s+${PAID_WHEN}`,
        "\\bpay(?:ment)?\\s+(?:only\\s+)?at\\s+the\\s+end\\b",
        "\\b(?:can|will|could|shall)\\s+pay\\s+(?:you\\s+)?later\\b|\\bpay(?:ment)?\\s+later\\b|\\bpayment\\s+baad\\s+(?:mein|me)\\b|\\bbaad\\s+(?:mein|me)\\s+(?:payment|paise)\\b",
        "\\b(?:it'?ll|it\\s+will)\\s+be\\s+(?:great|good)\\s+exposure\\b|\\bfor\\s+exposure\\b",
        "\\b(?:no|without|zero)\\s+(?:advance|upfront|deposit|token\\s+(?:amount|money))(?:\\s+payment)?\\b",
        "\\b(?:i|we)\\s+(?:don'?t|do\\s+not|won'?t|will\\s+not|can'?t|cannot)\\s+pay\\s+(?:any(?:thing)?\\s+)?(?:advance|upfront|in\\s+advance|before)\\b",
        "\\b(?:advance|upfront)\\s+(?:payment\\s+)?(?:nahi|nhi|nahin)(?:\\s+(?:denge|dunga|dungi|doonga|milega|de\\s+(?:sakte|sakta|sakti)|hoga|possible))?\\b",
        "\\b(?:launch|kaam|work|project|site|website|app|delivery)\\s+(?:(?:poora|pura|complete|live|khatam|done)\\s+)?(?:hone\\s+)?ke\\s+baad\\s+(?:hi\\s+)?(?:payment|paise|paisa|pay)\\b",
        "\\b(?:payment|paise|paisa)\\s+(?:sab\\s+|poora\\s+|pura\\s+|full\\s+)?(?:launch|kaam|work|project|delivery)\\s+(?:(?:poora|pura|complete|live|khatam)\\s+)?(?:hone\\s+)?ke\\s+baad\\b",
        "(?:लॉन्च|काम|प्रोजेक्ट|वेबसाइट|ऐप)(?: पूरा| पूरे| लाइव)?(?: होने)? के बाद (?:ही )?(?:पेमेंट|पैसे|भुगतान)",
        "(?:एडवांस|अग्रिम)(?: पेमेंट| भुगतान)? नहीं",
      ].join("|"),
      "gi",
    ),
  },
  {
    risk: "support",
    slot: "acceptance",
    why: "Free work with no end date. Agree how long free support lasts after launch.",
    re: new RegExp(
      [
        "\\b(?:free\\s+)?(?:lifetime|life-?long|life\\s+time|forever|permanent|unlimited)\\s+(?:free\\s+)?(?:support|maintenance|updates|bug\\s*fix(?:es|ing)?)\\b",
        "\\bfree\\s+(?:support|maintenance|updates|bug\\s*fix(?:es|ing)?)\\s+(?:forever|for\\s+ever|for\\s+life(?:time)?|lifetime|always|permanently)\\b",
        "\\b(?:always|hamesha)\\s+(?:ke\\s+liye\\s+)?free\\s+(?:support|maintenance|updates)\\b",
        "\\b(?:support|maintenance|updates)\\s+(?:bhi\\s+)?(?:hamesha|lifetime|life\\s*time)\\s+(?:ke\\s+liye\\s+)?free\\b",
        "(?:हमेशा|लाइफ़टाइम|लाइफटाइम|जीवनभर)(?: के लिए)? (?:फ़्री|फ्री|मुफ़्त|मुफ्त)",
      ].join("|"),
      "gi",
    ),
  },
];

// "Our customers pay after delivery" is a feature of their business, not how they pay you.
const THIRD_PARTY = /\b(?:users?|customers?|buyers?|people|patients?|students?|members?|guests?|clients?\s+of\s+\w+|riders?|shoppers?)\s+(?:can\s+|will\s+|should\s+|must\s+)?(?:\w+\s+){0,2}$/i;
const NOT_BEFORE = /\b(?:no|not|don'?t\s+need|without)\s+$/i;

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
    // "like Google Maps", "like Instagram login": a named feature, not the whole product.
    if (/^\s*(?:maps?|login|sign[- ]?in|pay|payments?|reviews?|ads|analytics|business|button|chat|integration|feed|link|page|shop|calendar|sheets?|forms?|drive|meet)\b/i.test(text.slice(m.index + m[0].length, m.index + m[0].length + 14))) continue;
    hits.push({
      term: m[0],
      kind: "reference",
      start: m.index,
      end: m.index + m[0].length,
      slot: "features",
      why: "Big products do hundreds of things. Which parts of it does the client actually mean?",
    });
  }
  for (const r of RISKY) {
    r.re.lastIndex = 0;
    while ((m = r.re.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 40), m.index);
      if (r.risk === "payment" && THIRD_PARTY.test(before)) continue;
      if (r.risk !== "payment" && NOT_BEFORE.test(before)) continue;
      hits.push({ term: m[0].trim(), kind: "risky", start: m.index, end: m.index + m[0].trim().length, slot: r.slot, why: r.why, risk: r.risk });
    }
  }
  // Keep the longest match when two overlap ("as soon as possible" over "soon").
  // A risky term wins over a vague word inside it ("until I am fully satisfied").
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const risky = hits.filter((h) => h.kind === "risky");
  const kept: VagueHit[] = [];
  for (const h of hits) {
    if (h.kind !== "risky" && risky.some((r) => h.start < r.end && r.start < h.end)) continue;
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
