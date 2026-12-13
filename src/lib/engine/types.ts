import type { Category, Group, ProjectType, SlotId, VagueHit } from "../types";

export type Lang = "en" | "hinglish" | "hi";
export type Status = "confirmed" | "unclear" | "excluded" | "optional";

export type Message = { id: string; role: "request" | "reply"; text: string };

export type Point = {
  id: string;
  m: number; // index of the message it quotes
  status: Status;
  slot: SlotId | null;
  category: Category;
  text: string;
  quote: string;
  start: number;
  end: number;
  reason?: string;
  source: "ai" | "rules";
  /** Set when a later sentence or message replaced this point. */
  replacedBy?: string;
  /** "client asked" when the point is a question the client asked. */
  note?: string;
};

export type Span = { m: number; start: number; end: number; quote: string };

export type Conflict = {
  id: string;
  kind: "pair" | "count" | "time" | "budget" | "changed";
  text: string;
  a: Span;
  b: Span;
  slot: SlotId | null;
};

export type SetAside = Span & { why: "instruction" | "not-client" };

export type ThreadQuestion = {
  id: string;
  slot: SlotId | null;
  text: string;
  options: string[];
  group: Group;
  lang: Lang;
};

export type ThreadReview = {
  messages: Message[]; // as shown: contacts and signatures hidden
  projectType: ProjectType;
  lang: Lang;
  points: Point[];
  conflicts: Conflict[];
  setAside: SetAside[];
  vague: (VagueHit & { m: number })[];
  unverified: { m: number; text: string; quote: string }[];
  slots: Partial<Record<SlotId, "confirmed" | "unclear" | "missing">>;
  questions: ThreadQuestion[];
  asksPrice: boolean;
  notARequest: boolean;
  masked: number;
};

export type DraftPoint = {
  status: Status | "confirmed" | "unclear";
  slot: SlotId | null;
  category: Category;
  text: string;
  quote: string;
  reason?: string;
};
