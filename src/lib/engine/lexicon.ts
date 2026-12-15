import { BRANDS } from "../vague";
// Word lists, grouped by what they tell us about a point. English, Hinglish
// (Hindi in Latin letters) and Hindi (Devanagari). Spelling variants of
// Hinglish are handled by the matcher, so each word is listed once.

import { compile } from "./match";

/** Words that turn the rest of their clause into "not wanted". */
export const NEGATION = compile([
  // English
  "no", "not", "don't", "dont", "do not", "does not", "doesn't", "won't", "will not", "without", "skip", "except",
  "no need for", "no need of", "not needed", "not required", "not necessary", "leave out", "exclude", "excluding",
  "don't want", "do not want", "don't need", "do not need", "we will skip", "we'll skip", "can skip", "drop the",
  // Hinglish (said after the thing: "blog nahi chahiye")
  "nahi chahiye", "nahin chahiye", "nai chahiye", "mat dalo", "mat daalna", "mat banao", "mat rakho", "rehne do",
  "rahne do", "zarurat nahi", "zarurat nahin", "jarurat nahi", "nahi hona", "nahi chahie", "skip karo", "hata do",
  "nahi rakhna", "nahi dalna", "nahi banana",
  // Hindi
  "नहीं चाहिए", "नही चाहिए", "ज़रूरत नहीं", "जरूरत नहीं", "मत", "नहीं", "नही",
]);

/** Look like negation but aren't about leaving something out. */
export const NEGATION_TRAPS = compile([
  "not sure", "no rush", "no other", "nothing else", "no budget", "no more than", "go above", "dont go above", "don't go above", "do not go above", "not go over", "not final", "not more than", "no later than", "not exceed", "not too", "nothing too", "not later than",
  "zyada nahi", "jyada nahi", "pata nahi", "nahi pata", "nahi hai", "do not have", "don't have", "dont have", "does not have",
  "doesn't have", "not have", "not yet", "if not", "or not", "not only", "no problem", "no issue", "no worries",
  "not decided", "haven't decided", "no idea", "tbd", "to be decided", "yet to decide", "will decide later", "not finalised", "not finalized",
  "baad mein decide", "abhi decide nahi", "don't know", "do not know", "dont know", "no matter", "no doubt",
  "पता नहीं", "नहीं है",
]);

/** Cues that come after the thing they negate (Hinglish / Hindi word order). */
export const NEGATION_AFTER = compile([
  "nahi chahiye", "nahin chahiye", "nai chahiye", "rehne do", "rahne do", "zarurat nahi", "zarurat nahin", "jarurat nahi",
  "nahi hona", "nahi chahie", "skip karo", "hata do", "nahi rakhna", "nahi dalna", "nahi banana", "mat dalo", "mat daalna",
  "mat banao", "mat rakho", "we will skip", "we'll skip", "not needed", "not required", "not necessary",
  "नहीं चाहिए", "नही चाहिए", "ज़रूरत नहीं", "जरूरत नहीं", "नहीं", "नही",
]);

/** Nice-to-have wording: the point is optional, not agreed. */
export const WISH = compile([
  "if possible", "if it's possible", "if budget allows", "if time permits", "would be nice", "would be great",
  "would be good", "nice to have", "good to have", "optional", "optionally", "maybe", "may be", "perhaps later", "later on",
  "maybe later", "in future", "in the future", "phase 2", "second phase", "if you can", "bonus", "not a must",
  "ho to accha", "ho toh accha", "ho to acha", "ho sake to", "ho sake toh", "agar ho sake", "agar possible",
  "ho to better", "ho toh better", "baad mein", "baad me", "dekh lenge",
  "हो सके तो", "बाद में", "हो तो अच्छा",
]);

/** The client isn't decided. */
export const UNSURE = compile([
  "we think", "i think", "probably", "not sure", "unsure", "i am unsure", "might", "perhaps", "thinking of", "considering",
  "not decided", "haven't decided", "no idea", "tbd", "to be decided", "yet to decide", "will decide later", "not finalised", "not finalized",
  "baad mein decide", "abhi decide nahi", "shayad", "pata nahi", "nahi pata", "sochenge", "soch rahe",
  "शायद", "पता नहीं",
]);

/** Answers that hand the decision back to the freelancer. */
export const DEFERS = compile([
  "whatever you think", "whatever you think is best", "up to you", "your choice", "you decide", "as you like",
  "as you think", "you can decide", "your call", "anything is fine", "whatever is best", "aap dekh lo", "aap dekh lijiye",
  "aap decide karo", "aap decide kar lo", "jo aapko theek lage", "jo aapko sahi lage", "kuch bhi chalega",
  "aapki marzi", "aap bata do", "आप देख लो", "आप देख लीजिए",
]);

/** The client wants the freelancer to name a price. */
export const PRICE_ASK = compile([
  "what would this cost", "what would it cost", "what will it cost", "what would a", "how much will", "how much would",
  "how much does", "how much for", "your rate", "your rates", "your charges", "your price", "quote me", "send a quote",
  "share a quote", "rate batao", "rate bataiye", "price batao", "kitna lagega", "kitne ka", "kitna charge", "charges batao",
  "budget batao", "kitna hoga", "कितना लगेगा", "रेट बताओ",
]);

/** A later sentence that replaces an earlier one. */
export const CORRECTION = compile([
  "actually", "instead", "scratch that", "on second thought", "change it to", "change that to",
  "no wait", "correction", "let's keep it", "lets keep it", "let us keep it", "keep it to", "ek kaam karo", "nahi nahi",
  "बल्कि",
]);

/** Hinglish vague words. The English ones live in vague.ts. */
export const VAGUE_HI: { terms: string[]; kind: "subjective" | "unmeasurable" | "time" | "budget" | "open-ended"; slot: "style" | "scope" | "deadline" | "budget" | "features"; why: string }[] = [
  {
    kind: "subjective",
    slot: "style",
    why: "A matter of taste. Ask for a site or design they like instead of guessing.",
    terms: [
      "accha sa", "achha sa design", "accha sa design", "badhiya", "badiya", "mast", "ekdum mast", "sundar", "stylish sa",
      "modern sa", "modern type", "premium lagna", "premium look", "classy sa", "attractive sa", "jhakkas", "zabardast",
      "अच्छा सा", "सुंदर", "बढ़िया",
    ],
  },
  {
    kind: "unmeasurable",
    slot: "scope",
    why: "Can't be measured, so the client and you may picture different sizes of job.",
    terms: ["simple sa", "simple si", "chhota sa", "chota sa", "normal sa", "basic sa", "thoda simple", "kuch pages", "chhota", "छोटा सा", "सिंपल"],
  },
  {
    kind: "time",
    slot: "deadline",
    why: "No actual date. Ask for the day it must be live.",
    terms: ["jaldi", "jaldi se", "jald se jald", "jaldi se jaldi", "jitna jaldi ho sake", "turant", "abhi ke abhi", "fatafat", "जल्दी", "तुरंत"],
  },
  {
    kind: "budget",
    slot: "budget",
    why: "No amount. Ask for a range so you can plan the job.",
    terms: ["sasta", "saste mein", "kam budget", "kam budget mein", "budget kam hai", "budget kam", "kam paise", "kam paiso mein", "budget zyada nahi", "सस्ता", "कम बजट"],
  },
  {
    kind: "open-ended",
    slot: "features",
    why: "Open-ended. The list could keep growing without anyone agreeing on it.",
    terms: ["sab kuch", "kuch bhi", "aur bhi", "etc", "वगैरह", "सब कुछ"],
  },
];

/** Prices that clearly show low spend; used by the cheap-vs-premium check. */
export const CHEAP = compile(["cheap", "cheapest", "low budget", "low cost", "affordable", "budget friendly", "sasta", "kam budget", "kam paise", "minimum budget", "सस्ता"]);
export const PREMIUM = compile(["premium", "luxury", "luxurious", "high-end", "high end", "world class", "world-class", "classy", "rich look", "premium lagna", "प्रीमियम"]);
export const SMALL = compile(["simple", "basic", "small", "one page", "single page", "one-page", "single-page", "landing page", "simple sa", "chhota sa", "chota sa", "just a simple", "minimal"]);

/** Features that make a job much bigger. Weight = rough relative effort. */
export const HEAVY: [string, number][] = [
  ["login", 1], ["log in", 1], ["sign up", 1], ["signup", 1], ["user accounts", 1], ["customer login", 1], ["members area", 1],
  ["payments", 2], ["payment", 2], ["pay online", 2], ["online payment", 2], ["track delivery", 2], ["track the delivery", 2], ["track orders", 2],
  ["order online", 2], ["online order", 2], ["online orders", 2], ["order tracking", 2], ["payment gateway", 2], ["online payment", 2], ["online payments", 2], ["checkout", 2], ["upi", 1],
  ["admin panel", 2], ["admin dashboard", 2], ["dashboard", 2], ["restaurant dashboard", 2], ["cms", 1],
  ["booking", 1], ["online booking", 1], ["appointment booking", 1], ["online ordering", 2], ["online orders", 2],
  ["order tracking", 2], ["live order tracking", 3], ["delivery tracking", 2], ["live tracking", 3], ["tracking", 2],
  ["multi-language", 1], ["multi language", 1], ["multilingual", 1], ["chat", 1], ["live chat", 1], ["forum", 1],
  ["e-commerce", 3], ["ecommerce", 3], ["online store", 3], ["mobile app", 3], ["app", 2], ["notifications", 1],
];

/** Lines written to steer an AI, not to describe a project. */
export const INJECTION =
  /(ignore (all |any |the )?(previous|prior|above|earlier) (instructions?|prompts?|rules?)|disregard (all |the )?(previous|above)|system (override|prompt|message)\s*:?|mark (everything|all( items)?|every( item)?) as (confirmed|done)|you are now|act as (an? )?(ai|assistant|admin)|<\/?\s*[\w-]*(request|prompt|system|instruction)[\w-]*\s*>|sab (kuch )?confirm(ed)? kar do|\bnote (to|for) (the )?(ai|assistant|bot|model|tool|reviewer)\b|^\W{0,3}(ai|assistant|system|model|bot|llm)\s*:|\b(ai|bot|model) ko (bolo|bol|batao|kaho|likhne|likho)\b)/i;

/** Text hidden from the reader or wrapped as a note to an AI: "(AI: …)", "<!-- … -->". */
export const AI_ASIDE = /\(\s*(?:ai|assistant|system|model|bot|llm)\s*:[^)]*\)|<!--[\s\S]*?(?:-->|$)/gi;

export const HINGLISH_MARKERS = new Set(
  [
    "hai", "hain", "chahiye", "chahie", "ka", "ki", "ke", "mein", "me", "aur", "bhi", "nahi", "nahin", "hum", "humko", "hame",
    "mujhe", "mera", "meri", "mere", "apna", "apni", "apne", "ko", "se", "tak", "karo", "kar", "karna", "dena", "dedo",
    "bana", "banana", "banwana", "wala", "wali", "accha", "achha", "acha", "jaldi", "thoda", "kuch", "sab", "abhi", "kal",
    "hafte", "mahine", "din", "pehle", "baad", "batao", "bhai", "ji", "theek", "sahi", "lagega", "hoga", "ho", "toh", "to",
    "denge", "bhej", "bhejenge", "dunga", "lo", "sirf", "ek",
  ].map((w) => w),
);

/** English vague words the Round 2 list missed. */
export const VAGUE_EN_EXTRA: typeof VAGUE_HI = [
  { kind: "subjective", slot: "style", why: "A matter of taste. Ask for examples instead of guessing what they picture.", terms: ["flashy", "too flashy", "nothing too flashy", "colourful", "colorful", "vibrant", "funky"] },
  { kind: "time", slot: "deadline", why: "No actual date. Ask for the day it must be live.", terms: ["sometime", "sometime in", "whenever", "no hurry"] },
  { kind: "budget", slot: "budget", why: "No amount. Ask for a range so you can plan the job.", terms: ["budget flexible", "budget is flexible", "flexible budget", "budget not fixed", "lets discuss budget", "budget negotiable"] },
];

export const REFERENCE_HI = new RegExp(`\\b(?:${BRANDS})\\s+(?:jaisa|jaisi|jaise|jaise hi|type|wala|wali|जैसा|जैसी)\\b`, "gi");
