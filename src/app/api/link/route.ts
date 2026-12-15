import { z } from "zod";
import { overLimit } from "@/lib/server/limit";
import { DAY, newId, run, storeReady } from "@/lib/server/store";

// A short link: the browser encrypts the long link's "#" part and keeps the key in the new
// link's own "#" part, so the server stores text it can't read.
export async function POST(request: Request) {
  if (!storeReady()) return Response.json({ error: "Not available" }, { status: 503 });
  if (overLimit("link-new", request, 60)) return Response.json({ error: "Too many at once. Try again in a minute." }, { status: 429 });
  const body = z.object({ d: z.string().min(10).max(40_000) }).safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const id = newId();
  try {
    await run(["SET", `l:${id}`, body.data.d, "EX", 60 * DAY]);
    return Response.json({ id });
  } catch {
    return Response.json({ error: "Couldn't save it. Try again." }, { status: 503 });
  }
}
