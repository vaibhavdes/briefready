export type ProjectType = "website" | "app" | "store" | "branding" | "content" | "other";

export type SlotId =
  | "goal"
  | "audience"
  | "deliverable"
  | "scope"
  | "features"
  | "content"
  | "style"
  | "deadline"
  | "budget"
  | "platform"
  | "revisions"
  | "acceptance";

export type Category =
  | "deliverable"
  | "feature"
  | "constraint"
  | "date"
  | "responsibility"
  | "budget"
  | "style"
  | "conflict"
  | "other";

export type VagueKind = "subjective" | "unmeasurable" | "time" | "optional" | "open-ended" | "budget" | "reference" | "risky";

export type VagueHit = {
  term: string;
  kind: VagueKind;
  start: number;
  end: number;
  slot: SlotId | null;
  why: string;
  /** For a risky term: what it puts at risk. */
  risk?: Risk;
};

export type Risk = "changes" | "payment" | "support";

export type Item = {
  id: string;
  status: "confirmed" | "unclear";
  slot: SlotId | null;
  category: Category;
  text: string;
  quote: string;
  start: number;
  end: number;
  reason?: string;
  // The soft phrase ("if possible", "maybe later") that turned this unclear.
  softener?: string;
  source: "ai" | "rules";
};

export type Unverified = { text: string; quote: string };

export type Question = {
  id: string;
  slot: SlotId | null;
  text: string;
  options: string[];
  group: Group;
};

export type Group = "start" | "price" | "timeline" | "later";

export type SlotState = "confirmed" | "unclear" | "missing";

export type Analysis = {
  text: string;
  projectType: ProjectType;
  items: Item[];
  unverified: Unverified[];
  vague: VagueHit[];
  slots: Partial<Record<SlotId, SlotState>>;
  questions: Question[];
  mode: "ai" | "rules";
  model?: string;
  notice?: string;
  masked: number;
  aiQuestions: { slot: SlotId | null; text: string; options: string[] }[];
};
