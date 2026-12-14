import { z } from "zod";
import { overLimit } from "@/lib/server/limit";
import { hashOf, MAX_SAVED } from "@/lib/server/saved";
import { DAY, newId, run, storeReady } from "@/lib/server/store";

// An encrypted copy of a review, to open it on another device. Kept for 30 days after its last change.
export async function POST(request: Request) {
  if (!storeReady()) return Response.json({ error: "Not available" }, { status: 503 });
  if (overLimit("saved-new", request, 10)) return Response.json({ error: "Too many at once. Try again in a minute." }, { status: 429 });
  const body = z.object({ d: z.string().min(10).max(MAX_SAVED) }).safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "This review is too large to copy." }, { status: 413 });
  const id = newId();
  const w = newId();
  try {
    await run(["SET", `r:${id}`, JSON.stringify({ d: body.data.d, w: hashOf(w), at: Date.now() }), "EX", 30 * DAY]);
    return Response.json({ id, w });
  } catch {
    return Response.json({ error: "Couldn't save a copy. Try again." }, { status: 503 });
  }
}
