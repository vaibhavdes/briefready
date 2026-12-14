import { z } from "zod";
import { safeBaseUrl } from "@/lib/net";
import { PROVIDERS } from "@/lib/providers";

const Body = z.object({
  provider: z.enum(["groq", "gemini", "sarvam", "custom"]),
  baseUrl: z.string().trim().max(300),
  apiKey: z.string().trim().max(300),
});

// Lists the models a key can use, so the dropdown never offers a retired one.
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { provider, apiKey } = parsed.data;

  const baseUrl = provider === "custom" ? safeBaseUrl(parsed.data.baseUrl) : PROVIDERS[provider].baseUrl;
  if (!baseUrl) return Response.json({ error: "The base URL must be a public https address." }, { status: 400 });
  const key = apiKey || (provider === "groq" ? process.env.GROQ_API_KEY : provider === "sarvam" ? process.env.SARVAM_API_KEY : undefined);
  if (!key) return Response.json({ error: "Add an API key first." }, { status: 400 });

  try {
    const res = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401 || res.status === 403) return Response.json({ error: "The key was rejected." }, { status: 400 });
    if (!res.ok) return Response.json({ error: `The provider answered with ${res.status}.` }, { status: 400 });
    const data = (await res.json()) as { data?: { id: string; context_window?: number }[] };
    // Leave out speech, safety and embedding models, and anything too small to read a long email.
    const ids = (data.data ?? [])
      .filter((m) => !m.context_window || m.context_window >= 8000)
      .map((m) => m.id.replace(/^models\//, ""))
      .filter((m) => !/whisper|tts|orpheus|guard|embed|audio|vision-preview|image|veo|imagen/i.test(m))
      .sort();
    return Response.json({ models: ids });
  } catch {
    return Response.json({ error: "Couldn't reach the provider." }, { status: 400 });
  }
}
