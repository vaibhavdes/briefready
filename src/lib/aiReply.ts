import { z } from "zod";

const SLOTS = [
  "goal", "audience", "deliverable", "scope", "features", "content",
  "style", "deadline", "budget", "platform", "revisions", "acceptance",
] as const;

const CATEGORIES = ["deliverable", "feature", "constraint", "date", "responsibility", "budget", "style", "conflict", "other"] as const;

// Lenient on purpose: one malformed item shouldn't throw away the rest of the answer.
const ItemSchema = z.object({
  status: z.enum(["confirmed", "unclear"]).catch("unclear"),
  slot: z.enum(SLOTS).nullable().catch(null),
  category: z.enum(CATEGORIES).catch("other"),
  text: z.string().trim().min(1),
  quote: z.string().catch(""),
  reason: z.string().optional().catch(undefined),
});

const QuestionSchema = z.object({
  slot: z.enum(SLOTS).nullable().catch(null),
  text: z.string().trim().min(1),
  options: z.array(z.string()).catch([]),
});

const ReplySchema = z.object({
  projectType: z.enum(["website", "app", "store", "branding", "content", "other"]).catch("other"),
  items: z.array(z.unknown()).catch([]),
  questions: z.array(z.unknown()).catch([]),
});

export type AiReply = {
  projectType: z.infer<typeof ReplySchema>["projectType"];
  items: z.infer<typeof ItemSchema>[];
  questions: z.infer<typeof QuestionSchema>[];
};

// Models sometimes wrap JSON in code fences or add a sentence before it.
export function parseAiReply(raw: string): AiReply | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const top = ReplySchema.safeParse(json);
  if (!top.success) return null;
  return {
    projectType: top.data.projectType,
    items: top.data.items.flatMap((i) => {
      const r = ItemSchema.safeParse(i);
      return r.success ? [r.data] : [];
    }),
    questions: top.data.questions.flatMap((q) => {
      const r = QuestionSchema.safeParse(q);
      return r.success ? [r.data] : [];
    }),
  };
}
