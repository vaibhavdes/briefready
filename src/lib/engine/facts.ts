// Plain facts found by rules, in English, Hinglish and Hindi. Each fact is a
// quote at a known position; whether it is agreed, wanted, a wish or a "no"
// is decided later from the words around it.

import * as chrono from "chrono-node";
import { extractByRules } from "../rules";
import type { Category, SlotId } from "../types";

export type Fact = { slot: SlotId | null; category: Category; text: string; start: number; end: number; quote: string };

type Rule = { re: RegExp; slot: SlotId; category: Category; label: (q: string) => string; keep?: (m: RegExpExecArray, text: string) => boolean };

const UNIT = "(?:(?:k|thousand|hazaar|hazar|hajar|aayiram|ayiram|lakhs?|lacs?|crores?|लाख|हज़ार|हजार)(?![a-z]))";
const AMT = `(?:(?:₹|rs\\.?|inr|\\$|usd)\\s?)?\\d[\\d,]*(?:\\.\\d+)?\\s?${UNIT}?`;
export const MONEY = new RegExp(
  `(?:(?:budget|बजट)\\s*(?:is|of|around|approx\\.?|~|hai|:|-)?\\s*)?(?:around\\s+|approx\\.?\\s+|max\\s+|upto\\s+|up to\\s+)?${AMT}(?:\\s?(?:-|to|se)\\s?${AMT})?(?:\\s?(?:rupees|rs\\b|inr|\\/-|रुपये|रुपए))?(?:\\s+(?:tak|max|maximum|per month|per article|a month|per post))?`,
  "gi",
);
const MONEY_NOT = /^\s*(?:followers|views|users|words|subscribers|steps|products|pages|items|posts|members|downloads|visitors|people|km|kg|sq)/i;

const NUMW = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|paanch|पांच|दो|तीन|चार|एक)";

const RULES: Rule[] = [
  {
    // "January ke end tak", "जनवरी के अंत तक", "end of January": a part of a month.
    re: /(?:\b(?:jan|feb|march|april|may|june|july|aug|sept?|oct|nov|dec)[a-z]*\b|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर)\s+(?:ke|ki|के|की)\s+(?:end|starting|start|beech|aakhir|akhir|shuru|अंत|आख़िर|आखिर|शुरू|शुरुआत|बीच)(?:\s+(?:tak|mein|me|se pehle|तक|में|से पहले))?/gi,
    slot: "deadline",
    category: "date",
    label: (q) => `Date: ${q}`,
  },
  {
    // Deliverables, every mention (the old pass only kept the first).
    re: /\b(?:website|web ?site|(?:\d+[- ]?pages?|one[- ]page|single[- ]page|simple|small|basic|new|business|company|clinic|personal|static|my|our|a|wordpress|wix|webflow|squarespace|e-?commerce|restaurant|school|hotel|salon|gym|cafe|travel|real estate|news|ngo|wedding|event|booking)\s+site|web ?app(?:lication)?|web portal|landing page|landing site|portfolio website|online store|online shop|e-?commerce(?: website| site| store)?|shopify store|store|mobile app|android app|app|logo|content plan)\b|वेबसाइट|मोबाइल ऐप|ऐप|लोगो/gi,
    slot: "deliverable",
    category: "deliverable",
    label: (q) => `Deliverable: ${q}`,
  },
  {
    // Work that isn't a website or an app: design pieces, video, systems.
    re: /\b(?:online\s+\w+\s+(?:shop|store)|(?:portfolio|marketing|existing|booking|blog|brand|product|college|school|shop|boutique|studio|agency|startup|saas)\s+site|(?:existing|our|my)\s+\w+\s+site|sell\s+(?:\w+\s+){0,3}online|social media (?:posts?|creatives|content|management)|(?:instagram|linkedin|facebook) (?:posts?|reels?|content|ads)|youtube shorts?|google ads|meta ads|ad campaigns?|seo|posters?|flyers?|brochures?|banners?|menu cards?|invitation cards?|wedding cards?|pitch decks?|slide decks?|presentations?|catalogues?|catalogs?|newsletters?|infographics?|thumbnails?|packaging design|(?:promo|promotional|explainer|product|training|wedding|highlights?|youtube|corporate|safety)?\s*videos?(?!\s+(?:consultations?|calls?|chats?|conferenc\w*))|reels?|blog posts?|(?:inventory|booking|billing|hr|crm|erp|attendance|ticketing|pos|school management|hospital management|leave)\s+(?:system|tool|software|app)|(?:power bi|internal|sales|analytics|cloud|reporting)\s+dashboard|(?:clinic|patient|student|customer|employee|vendor|client)\s+portal|rest api|chrome extension|browser extension|google sheets?)\b/gi,
    slot: "deliverable",
    category: "deliverable",
    label: (q) => `Deliverable: ${q.trim()}`,
  },
  {
    re: new RegExp(`(?<![\\w-])${NUMW}(?:\\s*(?:-|to)\\s*${NUMW})?\\s*(?:-\\s*)?(?:pages?|पेज|screens?)(?![\\w])`, "gi"),
    slot: "scope",
    category: "deliverable",
    label: (q) => `Size: ${q}`,
  },
  {
    // "200 products", and in Hinglish word order "products 150 hi honge".
    re: /\b\d[\d,]*\+?\s*(?:products?|items|skus?|प्रोडक्ट)(?![\w])|\b(?:products?|items)\s+\d[\d,]*\+?(?=\s+(?:hi|honge|hain|hai|hoga|ke|ok)\b|\s*[.,\n]|$)/gi,
    slot: "scope",
    category: "deliverable",
    label: (q) => `Products: ${q}`,
  },
  {
    // "Home, Courses, Faculty and Contact pages"
    re: /\b(?:[A-Z][a-z]+,\s*){1,}[A-Z][a-z]+\s+(?:and|&)\s+[A-Z][a-z]+\s+pages\b/g,
    slot: "scope",
    category: "deliverable",
    label: (q) => `Pages: ${q}`,
  },
  {
    re: /\b\d+\s+(?:words?|reels?|posts?|stories|creatives|articles?)\s+(?:each|per|a|every)\b[^.,\n]{0,12}|\b(?:mahine|month|hafte|week)\s+(?:ke|ka|ki|of)\s+\d+\b|\b\d+\s+(?:words)\b/gi,
    slot: "scope",
    category: "deliverable",
    label: (q) => `Quantity: ${q}`,
  },
  {
    re: /\b(?:instagram|facebook|youtube|linkedin)?\s*(?:reels?|posts?|creatives|stories|videos?)(?:\s+(?:aur|and|&)\s+(?:reels?|posts?|stories|videos?))+\b/gi,
    slot: "scope",
    category: "deliverable",
    label: (q) => `Deliverable: ${q.trim()}`,
  },
  {
    re: /\b(?:\d+\s+(?:per|a|every)\s+(?:week|day|month)|deliver\s+\d+\s+(?:per|a|every)\s+(?:week|day|month))\b/gi,
    slot: "deadline",
    category: "date",
    label: (q) => `Pace: ${q}`,
  },
  {
    re: /\b(?:(?:\d+|ek|do|teen|char|agle|next|is|iss)\s+(?:din|dino|hafte|hafton|mahine|mahino|saal)|kal|parso|aaj|diwali|holi|navratri|ganpati|ganesh chaturthi|eid|christmas|new year|dussehra|pongal|onam|rakhi|(?:jan|feb|march|april|may|june|july|aug|sept?|oct|nov|dec)[a-z]*)\s+(?:se pehle|se pahle|ke pehle|tak|mein|me|ke andar)\b/gi,
    slot: "deadline",
    category: "date",
    label: (q) => `Date: ${q}`,
  },
  {
    re: /(?:दिवाली|होली|नवरात्रि|मार्च|अप्रैल|मई|जून|जनवरी|फरवरी|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर|अगले हफ्ते|अगले महीने|\d+\s+(?:दिन|हफ्ते|महीने))\s+(?:से पहले|तक|में)/g,
    slot: "deadline",
    category: "date",
    label: (q) => `Date: ${q}`,
  },
  {
    re: /\b(?:android|ios|iphone|एंड्रॉइड|आईफोन)\b|एंड्रॉइड|आईफोन/gi,
    slot: "platform",
    category: "constraint",
    label: (q) => `Platform: ${q}`,
  },
  {
    re: /\b(?:instagram|facebook|youtube|linkedin|play store|app store|shopify|wordpress|wix|webflow)\b/gi,
    slot: "platform",
    category: "constraint",
    label: (q) => `Platform: ${q}`,
  },
  {
    // Domain or hosting, with what was said about it.
    // A dot inside a name ("sharma.in") doesn't end it.
    re: /[^.,;\n!?]*\b(?:domain|hosting|server)\b(?:[^.;\n!?]|\.(?=\w))*\)?/gi,
    slot: "platform",
    category: "constraint",
    label: (q) => `Setup: ${q.trim()}`,
  },
  {
    re: /\b(?:(?:by|before|till|until)\s+)?(?:tomorrow|this weekend|next week|this week|end of (?:the |this |next )?(?:month|week))\b|\b(?:in|within)\s+(?:\d+|one|two|three|four|five|six|a|an)\s+(?:days?|weeks?|months?)\b/gi,
    slot: "deadline",
    category: "date",
    label: (q) => `Date: ${q}`,
  },
  {
    re: /\b(?:online payments?|payment gateway|upi payments?|payments?|live order tracking|order tracking|delivery tracking|live tracking|enquir(?:y|ies) (?:by|on|via) (?:phone|whatsapp|email|call)|contact page|contact form|upload documents(?: securely)?|document upload|file upload|class schedule|admission form|notice board|cod|cash on delivery|upi|razorpay|paytm|phonepe|stripe|paypal|cashfree|instamojo|otp|phone otp|countdown timer|appointment booking|online appointment booking|book(?:ing)?\s+(?:an?\s+|their\s+|online\s+)?(?:appointments?|tables?|slots?|sessions?|classes|demos?|tickets?|rooms?|consultations?)|online booking|table booking|slot booking|online cake order|portfolio section|members area|forum|newsletter|chat button|whatsapp chat)\b/gi,
    slot: "features",
    category: "feature",
    label: (q) => `Feature: ${q}`,
  },
  {
    re: /\b(?!(?:landing|one|two|three|four|five|six|seven|eight|nine|ten|single|home|a|an|the|each|per|this|that|web|every|first|same|new|any|our|my|your|facebook|few|many|more|some)\b)([a-z]{3,})\s+(?:form|page|board|section|schedule|calendar)s?\b/gi,
    slot: "features",
    category: "feature",
    label: (q) => `Feature: ${q}`,
  },
  {
    // How the client's own customers pay, or how their partners get paid: a feature of the product.
    re: /\b(?:users?|customers?|clients?|patients?|students?|members?|buyers?|guests?|parents?|people|subscribers?|shoppers?)\s+(?:can\s+|should\s+|will\s+|must\s+|to\s+|would\s+)?(?:(?:also|easily|directly|then)\s+)?(?:pay|subscribe|recharge|tip|donate)\b[^.,;\n]{0,40}|\b(?:delivery\s+(?:boys?|partners?|staff|agents?)|drivers?|riders?|vendors?|sellers?|tutors?|teachers?|doctors?|workers?|service\s+providers?|partners?)\s+(?:get|are|will\s+be|should\s+be|must\s+be|to\s+be)\s+paid\b[^.,;\n]{0,25}|\b(?:customers?|users?|log|students?)\s+(?:online\s+)?(?:pay|payment)\s+kar(?:enge|ein|e|sakte|sake)\b[^.,;\n]{0,20}/gi,
    slot: "features",
    category: "feature",
    label: (q) => `Feature: ${q}`,
  },
  {
    // The tech the client asked for. Words that are also plain English only count when capitalised.
    re: /\b(?:react\s*native|reactjs|react\.js|next\.?js|nextjs|node\.?js|nodejs|vue(?:\.?js)?|nuxt|svelte|angular(?:js)?|express\.?js|nestjs|django|flask|fastapi|laravel|php|codeigniter|ruby on rails|spring boot|asp\.net|golang|kotlin|typescript|javascript|html(?:\s*(?:,|\/|and|&)\s*css)?|tailwind|bootstrap|mongodb|mongo|mysql|postgres(?:ql)?|sqlite|supabase|firebase|appwrite|redis|aws|amazon web services|azure|gcp|google cloud|vercel|netlify|heroku|digitalocean|hostinger|godaddy|bluehost|cloudflare|squarespace|framer|figma|mern|mean stack|magento|woocommerce|odoo|zoho|strapi|graphql|docker)\b/gi,
    slot: "platform",
    category: "constraint",
    label: (q) => `Tech: ${q}`,
  },
  {
    re: /\b(?:React|Node|Swift|Python|Java|Express)\b/g,
    slot: "platform",
    category: "constraint",
    label: (q) => `Tech: ${q}`,
  },
  {
    re: /\b(?:done means|done when|it'?s done when|complete when|accepted when|sign[- ]?off when|ready means)\b[^.\n]*/gi,
    slot: "acceptance",
    category: "constraint",
    label: (q) => `Done when: ${q.replace(/^(done means|done when|it'?s done when|complete when|accepted when|ready means)\s*/i, "")}`,
  },
  {
    re: /\b(?:to|so (?:that )?(?:we|i|people|customers) can|in order to)\s+(?:get|attract|increase|grow|sell|reach|bring|generate|boost|improve|showcase|build|collect|take)\b[^,.\n]*/gi,
    slot: "goal",
    category: "other",
    label: (q) => `Goal: ${q}`,
  },
  {
    re: /\b(?:for|from|to|by)\s+(?:our\s+)?(?:\d+\s+)?(?:local|young|working|small|new|existing|delivery)?\s*(?:families|customers|clients|students|parents|members|users|riders|patients|tourists|businesses|kids|women|men|drivers|staff|employees)\b/gi,
    slot: "audience",
    category: "other",
    label: (q) => `For: ${q.replace(/^(for|from|to|by)\s+/i, "")}`,
  },
  {
    re: /\b(?:\d+\s+)(?:\w+\s)?(?:riders|users|members|students|customers|employees|drivers|patients)\b/gi,
    slot: "audience",
    category: "other",
    label: (q) => `For: ${q}`,
  },
];

// "Photos hum bhej denge", "We'll send the photos", "content will be written by you".
const CONTENT_NOUN = /\b(?:photos?|pics?|pictures?|images?|content|text|copy|material|menu card|logo files?|videos?)\b|फोटो|कंटेंट/i;
const SUPPLY =
  /\b(?:we|we'll|we will|i|i'll|i will|hum|hum log|main|mai|humare paas)\b[^.,\n]{0,30}\b(?:send|provide|share|give|bhej\w*|de denge|denge|dunga|dungi|de dunga|dedenge)\b|\b(?:send|provide|share|give)\s+(?:you\s+)?(?:all\s+)?(?:the\s+)?(?:photos?|content|text)|\b(?:written|created|prepared|done|provided)\s+by\s+(?:you|u|the agency)\b|\b(?:you|u|aap)\b[^.,\n]{0,12}\b(?:write|create|prepare|likh\w*)\b|\bstock (?:photos|images)\b|हम (?:भेज|देंगे)/i;

function contentFacts(text: string, add: (f: Fact) => void) {
  const re = /[^.,;\n!?।]+/g;
  for (const m of text.matchAll(re)) {
    const clause = m[0];
    if (!CONTENT_NOUN.test(clause) || !SUPPLY.test(clause)) continue;
    const lead = clause.length - clause.trimStart().length;
    const q = clause.trim();
    add({ slot: "content", category: "responsibility", text: `Content: ${q}`, start: m.index! + lead, end: m.index! + lead + q.length, quote: q });
  }
}

const TALK = /\b(?:call|talk|speak|meet|discuss|reply|revert|get back|message|ping|baat|milte)\w*\b[^.,;!?\n]{0,25}$/i;
const NOT_DATES = /^(?:now|for now|right now|today itself|same|second|sec)$/i;

export function findFacts(text: string): Fact[] {
  const out: Fact[] = [];
  const add = (f: Fact) => {
    if (f.end <= f.start) return;
    if (out.some((o) => o.slot === f.slot && f.start < o.end && o.start < f.end)) return;
    out.push(f);
  };

  // Money first, so the wider quote ("Budget 50k-60k") wins over a part of it.
  for (const m of text.matchAll(MONEY)) {
    const q = m[0].trim();
    const start = m.index! + (m[0].length - m[0].trimStart().length);
    const hasMarker = /₹|rs\.?|inr|\$|usd|rupees|\/-|रुपये|रुपए|budget|बजट/i.test(q) || new RegExp(UNIT, "i").test(q);
    if (!hasMarker || !/\d/.test(q)) continue;
    if (MONEY_NOT.test(text.slice(start + q.length))) continue;
    // A year or a time is not money.
    if (/^\d{4}$/.test(q) || /^\d{1,2}[:.]\d{2}$/.test(q)) continue;
    add({ slot: "budget", category: "budget", text: `Budget: ${q.replace(/^budget\s*(?:is|of|around|hai|:)?\s*/i, "")}`, start, end: start + q.length, quote: q });
  }

  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      const raw = m[0];
      const lead = raw.length - raw.trimStart().length;
      const q = raw.trim().replace(/[\s,]+$/, "");
      if (!q || q.length < 2) continue;
      const start = m.index! + lead;
      add({ slot: r.slot, category: r.category, text: r.label(q), start, end: start + q.length, quote: q });
    }
  }

  contentFacts(text, add);

  for (const i of extractByRules(text)) {
    // The old money and deliverable rules are covered above.
    if (i.slot === "budget" || i.slot === "deliverable") continue;
    if (i.slot === "deadline" && NOT_DATES.test(i.quote.trim())) continue;
    // "Good evening", "every morning", "for ten years", "last year": not when the work is due.
    if (i.slot === "deadline" && (/\b(?:good|every|each)\s*$/i.test(text.slice(Math.max(0, i.start - 6), i.start)) || /\b(?:for|since|over|in the (?:last|past))\s*$/i.test(text.slice(Math.max(0, i.start - 16), i.start)) && /\byears?\b/i.test(i.quote) || /\b(?:last|ago|past|previous)\b/i.test(i.quote) || /^(?:for|since|over)\b.*\byears?\b/i.test(i.quote.trim()))) continue;
    // "One year of hosting", "one month of support": how long a service lasts, not a date.
    if (i.slot === "deadline" && /^\s*of\s+(?!the\b)/i.test(text.slice(i.end, i.end + 6))) continue;
    // "Call me on Monday" is about the conversation, not the project.
    if (i.slot === "deadline" && TALK.test(text.slice(Math.max(0, i.start - 40), i.start))) continue;
    add({ slot: i.slot, category: i.category, text: i.text, start: i.start, end: i.end, quote: i.quote });
  }

  // chrono also catches "for now"; drop dates that are only "now".
  const sorted = out.filter((f) => !(f.slot === "deadline" && /^(?:for\s+)?now$/i.test(f.quote.trim()))).sort((a, b) => a.start - b.start);
  // "online store website" is one thing to make, not two.
  const merged: Fact[] = [];
  for (const f of sorted) {
    const prev = [...merged].reverse().find((x) => x.slot === "deliverable");
    if (f.slot === "deliverable" && prev && prev.end <= f.start && /^ +$/.test(text.slice(prev.end, f.start))) {
      prev.end = f.end;
      prev.quote = text.slice(prev.start, prev.end);
      prev.text = `Deliverable: ${prev.quote}`;
      continue;
    }
    const prevTech = [...merged].reverse().find((x) => x.text.startsWith("Tech: "));
    if (f.text.startsWith("Tech: ") && prevTech && prevTech.end <= f.start && /^\s*(?:\+|\/|&|,|and|with)?\s*$/i.test(text.slice(prevTech.end, f.start))) {
      prevTech.end = f.end;
      prevTech.quote = text.slice(prevTech.start, prevTech.end);
      prevTech.text = `Tech: ${prevTech.quote}`;
      continue;
    }
    merged.push(f);
  }
  return merged;
}

/** Every amount in a money quote, in rupees. USD at ₹85. */
export function rupeeValues(q: string): number[] {
  const s = q.toLowerCase().replace(/,/g, "");
  const nums = [...s.matchAll(/(\d+(?:\.\d+)?)\s?(k|thousand|hazaar|hazar|hajar|aayiram|ayiram|lakhs?|lacs?|crores?|लाख|हज़ार|हजार)?/g)];
  if (!nums.length) return [];
  const lastUnit = nums.map((n) => n[2]).filter(Boolean).at(-1);
  const vals = nums.map((n) => {
    const unit = n[2] ?? lastUnit ?? "";
    const mult = /^k|thousand|haz|haj|a?ayiram|हज/.test(unit) ? 1e3 : /^la|लाख/.test(unit) ? 1e5 : /^cr/.test(unit) ? 1e7 : 1;
    return parseFloat(n[1]) * mult;
  });
  return /\$|usd/.test(s) ? vals.map((v) => v * 85) : vals;
}

/** Rupees from a money quote. Ranges give the upper end. */
export function rupees(q: string): number | null {
  const vals = rupeeValues(q);
  return vals.length ? Math.max(...vals) : null;
}

const WORDNUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1, ek: 1, do: 2, teen: 3, char: 4 };

/** Days until a deadline quote, when it can be told. */
export function daysUntil(q: string, now = new Date()): number | null {
  const s = q.toLowerCase();
  if (!/\d|today|tonight|tomorrow|week|month|day|weekend|aaj|kal|parso|hafte|mahine|din|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday/.test(s)) return null;
  if (/\b(today|tonight|aaj)\b/.test(s)) return 0;
  if (/\b(tomorrow|kal)\b/.test(s)) return 1;
  if (/\bparso\b/.test(s)) return 2;
  if (/\bthis weekend\b|\bweekend\b/.test(s)) return 6;
  if (/\b(this|next) week\b|\bagle hafte\b/.test(s)) return 7;
  const rel = s.match(/(\d+|one|two|three|four|five|six|a|an|ek|do|teen|char)\s+(day|din|week|hafte|month|mahine)/);
  if (rel) {
    const n = Number(rel[1]) || WORDNUM[rel[1]] || 1;
    return n * (/day|din/.test(rel[2]) ? 1 : /week|hafte/.test(rel[2]) ? 7 : 30);
  }
  if (/diwali|holi|eid|navratri|launch|event|wedding/.test(s)) return null;
  const d = chrono.parseDate(q, now, { forwardDate: true });
  if (!d) return null;
  return Math.max(0, Math.round((d.getTime() - now.getTime()) / 864e5));
}

export function pageCount(q: string): number | null {
  const m = q.toLowerCase().match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*(?:-|to)\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten))?\s*-?\s*(?:pages?|पेज)/);
  if (!m) return null;
  const v = (x: string) => Number(x) || WORDNUM[x] || 0;
  return m[2] ? v(m[2]) : v(m[1]);
}
