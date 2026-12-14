import type { Group, ProjectType, SlotId } from "./types";

export type SlotDef = {
  id: SlotId;
  label: string;
  group: Group;
  // Why it matters, shown on the Missing column.
  why: string;
  ask: { text: string; options: string[] };
  // Used when the client did say something, but it was vague. {quote} is replaced.
  clarify: { text: string; options: string[] };
};

export const PROJECT_TYPES: { id: ProjectType; label: string }[] = [
  { id: "website", label: "Website" },
  { id: "app", label: "Mobile app" },
  { id: "store", label: "Online store" },
  { id: "branding", label: "Logo / branding" },
  { id: "content", label: "Content / marketing" },
  { id: "other", label: "Something else" },
];

const common: Record<SlotId, SlotDef> = {
  goal: {
    id: "goal",
    label: "Main goal",
    group: "start",
    why: "Without a goal there's no way to judge if the work succeeded.",
    ask: {
      text: "What's the main thing this should achieve for you?",
      options: ["More enquiries or leads", "Selling online", "Showing your work / credibility", "Something else"],
    },
    clarify: { text: 'You mentioned {quote}. What result would tell you it worked?', options: [] },
  },
  audience: {
    id: "audience",
    label: "Who it's for",
    group: "later",
    why: "Design, tone and features all depend on who will use it.",
    ask: { text: "Who are the main people you want to reach with this?", options: [] },
    clarify: { text: 'When you say {quote}, who exactly do you mean?', options: [] },
  },
  deliverable: {
    id: "deliverable",
    label: "What's being made",
    group: "start",
    why: "Everything else depends on knowing what the deliverable actually is.",
    ask: { text: "To be sure I understood: what exactly should I deliver?", options: [] },
    clarify: { text: 'You mentioned {quote}. Can you tell me exactly what you need delivered?', options: [] },
  },
  scope: {
    id: "scope",
    label: "Size of the job",
    group: "price",
    why: "Size drives both the price and the timeline.",
    ask: { text: "Roughly how big is this?", options: [] },
    clarify: { text: 'You said {quote}. Roughly how big should it be?', options: [] },
  },
  features: {
    id: "features",
    label: "Features",
    group: "price",
    why: "Each feature adds time; unlisted ones turn into surprise extra work.",
    ask: { text: "Which features do you definitely need?", options: [] },
    clarify: { text: 'About {quote}: can you list exactly which features you mean?', options: [] },
  },
  content: {
    id: "content",
    label: "Who provides content",
    group: "price",
    why: "Writing text and sourcing photos is often a hidden extra job.",
    ask: {
      text: "Who will provide the text and photos?",
      options: ["You'll send everything", "I write it, you approve", "A mix, we'll decide per page"],
    },
    clarify: { text: 'You mentioned {quote}. Who will actually write the text and supply photos?', options: [] },
  },
  style: {
    id: "style",
    label: "Look and feel",
    group: "later",
    why: "Words like modern or clean mean different things to different people.",
    ask: { text: "Can you share 2–3 examples you like the look of (and one you don't)?", options: [] },
    clarify: {
      text: 'When you say {quote}, could you share 2–3 examples that match what you have in mind?',
      options: [],
    },
  },
  deadline: {
    id: "deadline",
    label: "Deadline",
    group: "timeline",
    why: "The date decides how much can fit in and whether a rush fee applies.",
    ask: {
      text: "When do you need this ready?",
      options: ["Within 1 week", "2–3 weeks", "About a month", "A fixed date (please share it)"],
    },
    clarify: {
      text: 'You mentioned {quote}. What actual date do you need it by, and is that date fixed?',
      options: ["Within 1 week", "2–3 weeks", "About a month", "A fixed date (please share it)"],
    },
  },
  budget: {
    id: "budget",
    label: "Budget",
    group: "price",
    why: "A budget range shapes what's realistic to promise.",
    ask: { text: "Do you have a budget range in mind?", options: ["Under ₹10k", "₹10k–25k", "₹25k–50k", "Above ₹50k"] },
    clarify: { text: 'You said {quote}. Could you give a rough budget range?', options: ["Under ₹10k", "₹10k–25k", "₹25k–50k", "Above ₹50k"] },
  },
  platform: {
    id: "platform",
    label: "Platform and setup",
    group: "price",
    why: "Technical setup changes cost and who manages it later.",
    ask: { text: "Any preference on platform or setup?", options: [] },
    clarify: { text: 'You mentioned {quote}. What setup do you have in mind?', options: [] },
  },
  revisions: {
    id: "revisions",
    label: "Revisions",
    group: "later",
    why: "Without a number, revisions can go on indefinitely.",
    ask: { text: "How many rounds of changes would you expect?", options: ["1 round", "2 rounds", "3 rounds"] },
    clarify: { text: 'You said {quote}. How many rounds of changes should the price include?', options: ["1 round", "2 rounds", "3 rounds"] },
  },
  acceptance: {
    id: "acceptance",
    label: "What counts as done",
    group: "later",
    why: "Most disputes start when \"done\" was never defined.",
    ask: {
      text: "What would need to be true for you to call this finished?",
      options: ["Live and working on my domain", "Files handed over", "After a final review call"],
    },
    clarify: { text: 'You mentioned {quote}. What exactly should be ready at hand-over?', options: [] },
  },
};

type Override = Partial<Pick<SlotDef, "label" | "why">> & { ask?: SlotDef["ask"] };

const overrides: Record<ProjectType, Partial<Record<SlotId, Override>>> = {
  website: {
    scope: {
      label: "Pages",
      ask: { text: "How many pages do you need?", options: ["1 page", "3–5 pages", "6–10 pages", "More than 10"] },
    },
    features: {
      ask: {
        text: "Which of these does the site need?",
        options: ["Contact / enquiry form", "Online booking", "Online payments", "Blog", "None, just information"],
      },
    },
    platform: {
      label: "Domain and hosting",
      ask: {
        text: "Do you already have a domain name and hosting?",
        options: ["I have both", "Only the domain", "Neither, please arrange it"],
      },
    },
  },
  app: {
    scope: { label: "Screens / user types", ask: { text: "Who will use the app, and roughly how many screens do you picture?", options: [] } },
    platform: {
      label: "Android / iOS",
      ask: { text: "Which phones should it work on?", options: ["Android only", "iPhone only", "Both"] },
    },
    acceptance: {
      ask: {
        text: "What counts as finished for the app?",
        options: ["Published on the Play Store / App Store", "A test build I can install", "Source code handed over"],
      },
    },
  },
  store: {
    scope: {
      label: "Products",
      ask: { text: "About how many products will you sell at launch?", options: ["Under 20", "20–100", "More than 100"] },
    },
    platform: {
      label: "Payments and delivery",
      ask: {
        text: "How should customers pay, and how will orders be delivered?",
        options: ["Online payment (UPI / cards)", "Cash on delivery", "Both"],
      },
    },
  },
  branding: {
    scope: {
      label: "Brand items needed",
      ask: {
        text: "Which items do you need?",
        options: ["Logo only", "Logo + colours and fonts", "Logo + cards / stationery", "Social media templates"],
      },
    },
    features: { label: "Usage", ask: { text: "Where will the brand mostly be used?", options: ["Online / social media", "Print", "Signage", "All of these"] } },
    platform: {
      label: "File formats",
      ask: { text: "Which file formats do you need at the end?", options: ["PNG / JPG", "Vector (SVG / AI / PDF)", "All source files"] },
    },
  },
  content: {
    scope: { label: "How many pieces", ask: { text: "How many pieces, and about how long is each one?", options: [] } },
    platform: {
      label: "Where it's published",
      ask: { text: "Where will this be published?", options: ["Website / blog", "Instagram", "LinkedIn", "Somewhere else"] },
    },
    content: { label: "Inputs and approvals", ask: { text: "Who shares the source material, and who approves the final pieces?", options: [] } },
  },
  other: {},
};

const ORDER: SlotId[] = [
  "goal",
  "deliverable",
  "scope",
  "features",
  "content",
  "budget",
  "platform",
  "deadline",
  "style",
  "audience",
  "revisions",
  "acceptance",
];

export function checklist(type: ProjectType): SlotDef[] {
  return ORDER.map((id) => {
    const o = overrides[type][id] ?? {};
    return { ...common[id], ...o, ask: o.ask ?? common[id].ask };
  });
}

export function slotDef(type: ProjectType, id: SlotId): SlotDef {
  return checklist(type).find((s) => s.id === id)!;
}

export const SLOT_IDS = ORDER;

const TYPE_WORDS: Record<Exclude<ProjectType, "other">, RegExp> = {
  store: /\b(online store|online shop|e-?commerce|ecommerce|shopify|sell (?:my |our )?products|sell online|cart|woocommerce)\b/i,
  app: /\b(mobile app|android app|ios app|iphone app|app\b|application for (?:android|ios|phones?)|play ?store|app ?store)/i,
  branding: /\b(logo|brand identity|branding|visiting cards?|business cards?|brand guidelines?)\b/i,
  content: /\b(blog posts?|articles?|copywriting|social media posts?|instagram posts?|reels|captions|newsletter content|content calendar)\b/i,
  website: /\b(website|web ?site|(?:\d+[- ]?pages?|one[- ]page|single[- ]page|simple|small|basic|new|business|company|clinic|personal|static|my|our|a)\s+site|landing page|web page|webpage|portfolio site|wordpress)\b/i,
};

export function detectProjectType(text: string): { type: ProjectType; quote: string | null } {
  // Order matters: a "website with online shop" is a store, an "app" mention beats a generic website.
  for (const type of ["store", "app", "branding", "website", "content"] as const) {
    const m = text.match(TYPE_WORDS[type]);
    if (m) return { type, quote: m[0] };
  }
  return { type: "other", quote: null };
}
