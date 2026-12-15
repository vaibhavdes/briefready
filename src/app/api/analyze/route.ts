import { z } from "zod";
import { safeBaseUrl } from "@/lib/net";
import type { AiTarget } from "@/lib/engine/llm";
import { runReview } from "@/lib/engine/run";
import { PROVIDERS } from "@/lib/providers";
import { record } from "@/lib/server/health";
import { storeReady } from "@/lib/server/store";

const Draft = z.object({
  status: z.enum(["confirmed", "unclear", "excluded", "optional"]).catch("unclear"),
  slot: z.string().max(20).nullable().catch(null),
  category: z.string().max(20).catch("other"),
  text: z.string().max(200).catch(""),
  quote: z.string().max(400).catch(""),
  reason: z.string().max(400).optional().catch(undefined),
});

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["request", "reply"]), text: z.string().trim().min(1).max(6000) }))
    .min(1)
    .max(12),
  projectType: z.enum(["website", "app", "store", "branding", "content", "other"]).nullable(),
  ai: z.object({
    provider: z.enum(["groq", "gemini", "sarvam", "custom"]).catch("groq"),
    model: z.string().trim().max(120),
    baseUrl: z.string().trim().max(300),
    apiKey: z.string().trim().max(300),
  }),
  drafts: z.record(z.string(), z.array(Draft).max(80)).optional(),
});

// Light protection for the shared keys. People using their own key aren't limited here.
const hits = new Map<string, number[]>();
function overLimit(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 8;
}

// Sarvam first: on our 50 labelled messages it was as accurate as Groq and answered in about
// half a second, where Groq's free tier took 1.5 to 9 seconds. Groq is the fallback.
function sharedTargets(model: string): AiTarget[] {
  const out: AiTarget[] = [];
  if (process.env.SARVAM_API_KEY) {
    out.push({ label: "Sarvam", baseUrl: PROVIDERS.sarvam.baseUrl, apiKey: process.env.SARVAM_API_KEY, model: process.env.SARVAM_MODEL || PROVIDERS.sarvam.models[0] });
  }
  if (process.env.GROQ_API_KEY) {
    const first = model && PROVIDERS.groq.models.includes(model) ? model : (process.env.GROQ_MODEL ?? PROVIDERS.groq.models[0]);
    for (const m of [first, ...PROVIDERS.groq.models.filter((x) => x !== first)]) {
      out.push({ label: "Groq", baseUrl: PROVIDERS.groq.baseUrl, apiKey: process.env.GROQ_API_KEY, model: m });
    }
  }
  return out;
}

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Paste a message between 1 and 6,000 characters." }, { status: 400 });
  }
  const { messages, projectType, ai } = parsed.data;
  if (messages.reduce((a, m) => a + m.text.length, 0) > 24_000) {
    return Response.json({ error: "This conversation is too long to review in one go. Start a new review with the latest messages." }, { status: 400 });
  }
  const drafts: Record<number, z.infer<typeof Draft>[]> = {};
  for (const [k, v] of Object.entries(parsed.data.drafts ?? {})) if (/^\d+$/.test(k)) drafts[Number(k)] = v;

  let targets: AiTarget[] = [];
  if (ai.apiKey) {
    const baseUrl = ai.provider === "custom" ? safeBaseUrl(ai.baseUrl) : PROVIDERS[ai.provider].baseUrl;
    if (!baseUrl) return Response.json({ error: "The custom base URL must be a public https address." }, { status: 400 });
    const model = ai.model || PROVIDERS[ai.provider].models[0];
    if (!model) return Response.json({ error: "Choose a model in AI settings." }, { status: 400 });
    const label = PROVIDERS[ai.provider].label;
    targets = [{ label, baseUrl, apiKey: ai.apiKey, model }];
    if (ai.provider === "groq") for (const m of PROVIDERS.groq.models.filter((x) => x !== model)) targets.push({ label, baseUrl, apiKey: ai.apiKey, model: m });
  } else if (ai.provider !== "custom") {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (!overLimit(ip)) targets = sharedTargets(ai.provider === "groq" ? ai.model : "");
  }

  // Only the shared keys are counted on the status page; people's own keys are their business.
  const shared = !ai.apiKey;
  const calls: Promise<void>[] = [];
  const t0 = Date.now();
  try {
    const result = await runReview({
      messages,
      projectType,
      drafts: drafts as never,
      targets,
      onAttempt: (label, ok, ms, note) => {
        if (shared && (label === "Sarvam" || label === "Groq")) calls.push(record(label === "Sarvam" ? "sarvam" : "groq", ok, ms, note));
      },
    });
    calls.push(record("review", true, Date.now() - t0, result.mode));
    await Promise.all(calls);
    return Response.json(result);
  } catch (e) {
    await record("review", false, Date.now() - t0, e instanceof Error ? e.message.slice(0, 60) : "error");
    return Response.json({ error: "The review didn't finish. Try again." }, { status: 500 });
  }
}

// Lets the settings dialog say whether a shared key is available.
export async function GET() {
  // Which built-in AI answers first, and the backup, so the page can say so.
  const seen = new Set<string>();
  const models = sharedTargets("").filter((t) => !seen.has(t.label) && seen.add(t.label)).map((t) => ({ label: t.label === "Sarvam" ? "Sarvam AI" : t.label, model: t.model }));
  return Response.json({ sharedKey: Boolean(process.env.GROQ_API_KEY || process.env.SARVAM_API_KEY), models, media: Boolean(process.env.SARVAM_API_KEY), store: storeReady() });
}
