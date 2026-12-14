import { record } from "@/lib/server/health";
import { overLimit } from "@/lib/server/limit";
import { readImage } from "@/lib/server/sarvam";

export const maxDuration = 60;

const TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

// Reads the text in one screenshot. The image is sent to Sarvam and not kept here.
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const own = String(form?.get("key") ?? "").trim().slice(0, 300);
  const key = own || process.env.SARVAM_API_KEY || "";
  if (!key) return Response.json({ error: "Reading screenshots needs a Sarvam key. Add one in AI settings." }, { status: 503 });
  if (!(file instanceof Blob) || !TYPES.has(file.type)) return Response.json({ error: "Choose a PNG or JPG screenshot." }, { status: 400 });
  if (file.size > 4_000_000) return Response.json({ error: "That image is too large. Use a screenshot under 4 MB." }, { status: 413 });
  if (!own && overLimit("image", request, 12)) return Response.json({ error: "Too many screenshots in a minute. Wait a moment and try again." }, { status: 429 });
  const t0 = Date.now();
  try {
    const blocks = await readImage(file, file.type === "image/png" ? "shot.png" : "shot.jpg", key);
    if (!own) await record("screenshot", true, Date.now() - t0);
    return Response.json({ blocks });
  } catch (e) {
    const err = e as Error & { status?: number };
    if (!own) await record("screenshot", false, Date.now() - t0, err.message);
    const busy = err.status === 429 || err.status === 503;
    return Response.json(
      { error: busy ? "Sarvam is busy. Try the screenshot again in a minute, or type the message." : "Couldn't read that screenshot. Try a clearer one, or type the message." },
      { status: busy ? 503 : 502 },
    );
  }
}
