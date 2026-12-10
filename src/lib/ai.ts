import "server-only";
import { checklist, PROJECT_TYPES } from "./checklists";
import { parseAiReply } from "./aiReply";
import type { DraftItem, DraftQuestion } from "./review";
import type { ProjectType, SlotId } from "./types";

function systemPrompt(type: ProjectType | null) {
  const slots = checklist(type ?? "website")
    .map((s) => `- ${s.id}: ${s.label}`)
    .join("\n");
  return `You help a freelancer review a project request from a client. Your only job is to report what the client actually wrote. Never fill gaps with your own assumptions.

Return JSON with this shape:
{
  "projectType": one of ${PROJECT_TYPES.map((p) => `"${p.id}"`).join(", ")},
  "items": [
    {
      "status": "confirmed" | "unclear",
      "slot": one of the slot ids below, or null,
      "category": "deliverable" | "feature" | "constraint" | "date" | "responsibility" | "budget" | "style" | "conflict" | "other",
      "text": short plain summary, max 12 words,
      "quote": the exact words from the request that support it, copied character for character,
      "reason": for unclear items only, one sentence on what is unclear and why it matters
    }
  ],
  "questions": [
    { "slot": slot id or null, "text": one friendly question to send the client, "options": 0-4 short answer choices }
  ]
}

Slot ids:
${slots}

Rules:
1. Only include things the request states. Do not list missing information; that is worked out separately.
2. "quote" must be copied exactly from the request. Use the shortest phrase that proves the point. Never paraphrase, never join two separate phrases, never quote your own words.
3. "confirmed" means clearly and specifically stated. If it is subjective (modern, nice), unmeasurable (simple, fast), soft (if possible, maybe), open-ended (etc.) or compared to another product (like Amazon), it is "unclear".
4. One item per fact. List every feature, deliverable, date, amount and responsibility separately.
5. If two statements contradict each other, add an item with category "conflict", status "unclear", and quote one of them.
6. Questions: one for each unclear point and for the most important things the request leaves out (goal, size, content, budget, deadline). Write them the way a polite freelancer would on WhatsApp. Keep each under 25 words. Offer choices when there are obvious ones. Money choices use the currency and style the client used (15k, ₹50,000); if the client gave none, leave amounts out of the options.
7. Reply with JSON only.`;
}

export type AiResult = {
  projectType: ProjectType;
  items: DraftItem[];
  questions: DraftQuestion[];
};

export class AiError extends Error {
  constructor(
    message: string,
    public kind: "auth" | "rate" | "model" | "network" | "format",
  ) {
    super(message);
  }
}

export async function analyseWithAi(opts: {
  text: string;
  projectType: ProjectType | null;
  baseUrl: string;
  apiKey: string;
  model: string;
}): Promise<AiResult> {
  const body = {
    model: opts.model,
    temperature: 0.1,
    messages: [
      { role: "system", content: systemPrompt(opts.projectType) },
      {
        role: "user",
        content: `${opts.projectType ? `Project type (chosen by the user): ${opts.projectType}\n\n` : ""}Client's request:\n"""\n${opts.text}\n"""`,
      },
    ],
    response_format: { type: "json_object" },
    // Groq counts this reservation against the per-minute token limit, so keep it near real use (600-900).
    max_completion_tokens: 1500,
    // gpt-oss thinks before it answers. On this task "low" gives the same items for about half
    // the tokens, and without it the 20b model can spend its whole budget thinking and return nothing.
    ...(/gpt-oss/.test(opts.model) && { reasoning_effort: "low" }),
  };

  let raw = await call(opts, body);
  let parsed = parseAiReply(raw);
  if (!parsed) {
    // One retry, telling the model what went wrong.
    raw = await call(opts, {
      ...body,
      messages: [...body.messages, { role: "assistant", content: raw }, { role: "user", content: "That wasn't valid JSON in the shape I asked for. Reply again with JSON only." }],
    });
    parsed = parseAiReply(raw);
  }
  if (!parsed) throw new AiError("The model's answer couldn't be read.", "format");

  return {
    projectType: parsed.projectType,
    items: parsed.items.map((i) => ({ ...i, slot: i.slot as SlotId | null })),
    questions: parsed.questions.map((q) => ({ ...q, slot: q.slot as SlotId | null })),
  };
}

async function call(opts: { baseUrl: string; apiKey: string }, body: object, waited = false): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${opts.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new AiError("Couldn't reach the AI service.", "network");
  }

  if (res.status === 400 && "response_format" in body) {
    // Some OpenAI-compatible services reject JSON mode or the newer options. Retry with the
    // plain request; the prompt already asks for JSON.
    const rest: Record<string, unknown> = { ...body };
    delete rest.response_format;
    delete rest.reasoning_effort;
    delete rest.max_completion_tokens;
    return call(opts, rest, waited);
  }
  if (res.status === 429 && !waited) {
    // The per-minute window often frees up within seconds; waiting once beats falling back.
    const wait = Number(res.headers.get("retry-after"));
    if (wait > 0 && wait <= 8) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      return call(opts, body, true);
    }
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    if (res.status === 401 || res.status === 403) throw new AiError("The API key was rejected.", "auth");
    if (res.status === 429) throw new AiError("The AI service's rate limit was reached.", "rate");
    if (res.status === 404) throw new AiError("That model wasn't found for this provider.", "model");
    throw new AiError(`The AI service returned an error (${res.status}). ${detail.slice(0, 120)}`, "model");
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}
