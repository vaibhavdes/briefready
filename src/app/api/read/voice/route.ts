import { record } from "@/lib/server/health";
import { overLimit } from "@/lib/server/limit";
import { transcribe } from "@/lib/server/sarvam";

export const maxDuration = 40;

// Writes down one piece of a voice note (up to 30 seconds). The audio is sent to Sarvam and not kept here.
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const own = String(form?.get("key") ?? "").trim().slice(0, 300);
  const key = own || process.env.SARVAM_API_KEY || "";
  if (!key) return Response.json({ error: "Voice notes need a Sarvam key. Add one in AI settings." }, { status: 503 });
  if (!(file instanceof Blob) || !(file.type.startsWith("audio/") || file.type === "video/webm" || file.type === "application/ogg" || file.type === "")) {
    return Response.json({ error: "Choose a voice note or audio file." }, { status: 400 });
  }
  if (file.size > 3_500_000) return Response.json({ error: "That piece of audio is too large." }, { status: 413 });
  if (!own && overLimit("voice", request, 40)) return Response.json({ error: "Too many voice notes in a minute. Wait a moment and try again." }, { status: 429 });
  const t0 = Date.now();
  try {
    const r = await transcribe(file, String(form?.get("name") ?? "voice.wav").slice(0, 80), key);
    if (!own) await record("voice", true, Date.now() - t0);
    return Response.json(r);
  } catch (e) {
    const err = e as Error & { status?: number };
    if (!own) await record("voice", false, Date.now() - t0, err.message);
    const long = /30 seconds|duration|too long/i.test(err.message);
    const busy = err.status === 429 || err.status === 503;
    return Response.json(
      { error: long ? "That voice note is too long to send as it is. Try it in Chrome or Edge, which can split it." : busy ? "Sarvam is busy. Try again in a minute." : "Couldn't write down that voice note. Try again, or type it." },
      { status: busy ? 503 : 502 },
    );
  }
}
