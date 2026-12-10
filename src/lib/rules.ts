import * as chrono from "chrono-node";
import { detectProjectType } from "./checklists";
import type { Category, Item, SlotId } from "./types";

// The rules pass finds the plain, checkable facts: what is being made, page
// counts, money, dates, named features. It runs on every request, with or
// without AI, so the review never depends on the model alone.

type Rule = { re: RegExp; slot: SlotId; category: Category; label: (m: string) => string };

const NUM = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)";

const RULES: Rule[] = [
  {
    re: new RegExp(`\\b${NUM}(?:\\s*(?:-|to)\\s*${NUM})?\\s*(?:pages?|screens?|sections?)\\b`, "gi"),
    slot: "scope",
    category: "deliverable",
    label: (m) => `Size: ${m}`,
  },
  {
    re: new RegExp(`\\b${NUM}\\s+(?:products?|items?|posts?|articles?|blogs?|reels?|videos?|designs?)\\b`, "gi"),
    slot: "scope",
    category: "deliverable",
    label: (m) => `Quantity: ${m}`,
  },
  {
    re: /(?:₹|rs\.?|inr|\$|usd)\s?\d[\d,]*(?:\.\d+)?\s?(?:k|lakh|lakhs|l|thousand)?\b|\b\d[\d,]*(?:\.\d+)?\s?(?:k|lakh|lakhs|thousand)?\s?(?:rupees|rs\b|inr|\/-)|\bbudget(?: is| of| around| approx\.?| ~)?\s*(?:₹|rs\.?)?\s?\d[\d,]*\s?(?:k|lakh|lakhs)?\b/gi,
    slot: "budget",
    category: "budget",
    label: (m) => `Budget: ${m.trim().replace(/^budget\s*(?:is|of|around|approx\.?|~)?\s*/i, "")}`,
  },
  {
    re: new RegExp(`\\b(?:${NUM}|unlimited)\\s+(?:rounds?\\s+of\\s+)?(?:revisions?|changes|iterations)\\b|\\b(?:revisions?|changes)\\s*(?:max|maximum|:)?\\s*${NUM}\\b`, "gi"),
    slot: "revisions",
    category: "constraint",
    label: (m) => `Revisions: ${m}`,
  },
  {
    re: /\b(?:android(?: and | & |\/)ios|ios(?: and | & |\/)android|both android and ios|android|ios|iphone|wordpress|shopify|wix|webflow|woocommerce|react native|flutter|already have (?:a |the |our )?(?:domain|hosting)|(?:our|my|the) domain)\b/gi,
    slot: "platform",
    category: "constraint",
    label: (m) => `Platform: ${m}`,
  },
  {
    re: /\b(?:contact form|enquiry form|inquiry form|booking(?: system| form)?|appointment booking|online orders?|order online|online ordering|online payments?|payment gateway|upi payments?|pay online|cash on delivery|login|sign ?up|user accounts?|blog|gallery|portfolio section|menu|testimonials|reviews|google maps?|map|whatsapp (?:button|chat|integration)|live chat|chatbot|search|filters?|cart|wishlist|checkout|admin panel|dashboard|newsletter|notifications?|order tracking|track (?:the )?delivery|multi-?language|hindi version|marathi version|seo)\b/gi,
    slot: "features",
    category: "feature",
    label: (m) => `Feature: ${m}`,
  },
  {
    re: /\b(?:visiting cards?|business cards?|letterheads?|(?:instagram|social media) (?:templates?|posts?|creatives?)|brand guidelines?|style guide|packaging(?: design)?|brochures?|flyers?)\b/gi,
    slot: "scope",
    category: "deliverable",
    label: (m) => `Deliverable: ${m}`,
  },
  {
    re: /\b(?:i|we)(?:'ll| will| can| shall)? (?:provide|send|share|give|write)(?: you)?(?: all)?(?: the)? (?:content|text|photos|images|pictures|copy|material)\b|\b(?:you|u) (?:can |will |should )?(?:write|create|prepare)(?: the| all)? (?:content|text|copy)\b|\b(?:use )?stock (?:photos|images)\b/gi,
    slot: "content",
    category: "responsibility",
    label: (m) => `Content: ${m}`,
  },
];

const FESTIVALS =
  /\b(?:before|by|till|until|for)\s+(?:diwali|holi|christmas|new year|eid|ganesh chaturthi|ganpati|navratri|dussehra|pongal|onam|raksha bandhan|independence day|republic day|the wedding|our launch|launch|the event)\b/gi;

let counter = 0;
const nextId = () => `r${++counter}`;

function push(items: Item[], slot: SlotId | null, category: Category, text: string, start: number, quote: string) {
  if (items.some((i) => i.slot === slot && start < i.end && i.start < start + quote.length)) return;
  items.push({ id: nextId(), status: "confirmed", slot, category, text, quote, start, end: start + quote.length, source: "rules" });
}

export function extractByRules(text: string): Item[] {
  const items: Item[] = [];

  const type = detectProjectType(text);
  if (type.quote) {
    const start = text.toLowerCase().indexOf(type.quote.toLowerCase());
    push(items, "deliverable", "deliverable", `Deliverable: ${type.quote.toLowerCase()}`, start, text.slice(start, start + type.quote.length));
  }

  for (const r of RULES) {
    r.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = r.re.exec(text))) {
      const q = m[0].trim();
      if (!q) continue;
      push(items, r.slot, r.category, r.label(q), m.index, text.slice(m.index, m.index + q.length));
    }
  }

  const ref = new Date();
  for (const d of chrono.parse(text, ref, { forwardDate: true })) {
    const q = d.text;
    // Bare numbers like "5" or "15k" are not dates.
    if (!/[a-z]/i.test(q)) continue;
    push(items, "deadline", "date", `Date: ${q}`, d.index, q);
  }
  FESTIVALS.lastIndex = 0;
  let f: RegExpExecArray | null;
  while ((f = FESTIVALS.exec(text))) {
    push(items, "deadline", "date", `Date: ${f[0]}`, f.index, f[0]);
  }

  return items.sort((a, b) => a.start - b.start);
}
