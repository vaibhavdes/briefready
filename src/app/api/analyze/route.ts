import { z } from "zod";
import { analyse, safeBaseUrl, type AiTarget } from "@/lib/analyze";
import { PROVIDERS } from "@/lib/providers";

const Body = z.object({
  text: z.string().trim().min(3).max(6000),
  projectType: z.enum(["website", "app", "store", "branding", "content", "other"]).nullable(),
  ai: z.object({
    provider: z.enum(["groq", "gemini", "custom"]),
    model: z.string().trim().max(120),
    baseUrl: z.string().trim().max(300),
    apiKey: z.string().trim().max(300),
  }),
});

// Light protection for the shared server key. Users with their own key aren't limited here.
const hits = new Map<string, number[]>();
function overLimit(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 8;
}

function groqFallbacks(provider: string, model: string) {
  return provider === "groq" ? PROVIDERS.groq.models.filter((m) => m !== model) : [];
}

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Paste a request between 3 and 6,000 characters." }, { status: 400 });
  }
  const { text, projectType, ai } = parsed.data;

  let target: AiTarget = null;
  const baseUrl = ai.provider === "custom" ? safeBaseUrl(ai.baseUrl) : PROVIDERS[ai.provider].baseUrl;
  if (ai.provider === "custom" && ai.baseUrl && !baseUrl) {
    return Response.json({ error: "The custom base URL must be a public https address." }, { status: 400 });
  }

  if (ai.apiKey && baseUrl && ai.model) {
    target = { baseUrl, apiKey: ai.apiKey, model: ai.model, fallbacks: groqFallbacks(ai.provider, ai.model) };
  } else if (!ai.apiKey && ai.provider === "groq" && process.env.GROQ_API_KEY) {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (!overLimit(ip)) {
      const model = ai.model || process.env.GROQ_MODEL || PROVIDERS.groq.models[0];
      target = { baseUrl: PROVIDERS.groq.baseUrl, apiKey: process.env.GROQ_API_KEY, model, fallbacks: groqFallbacks("groq", model) };
    }
  }

  const result = await analyse(text, projectType, target);
  return Response.json(result);
}

// Lets the settings dialog say whether a shared key is available.
export async function GET() {
  return Response.json({ sharedKey: Boolean(process.env.GROQ_API_KEY) });
}
