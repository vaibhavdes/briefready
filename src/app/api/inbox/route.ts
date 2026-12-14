import { overLimit } from "@/lib/server/limit";
import { DAY, newId, run, storeReady } from "@/lib/server/store";

// A mailbox for one review: the client's answers and sign-off arrive here,
// encrypted in their browser with a key only the two links carry.
export async function POST(request: Request) {
  if (!storeReady()) return Response.json({ error: "Not available" }, { status: 503 });
  if (overLimit("inbox-new", request, 20)) return Response.json({ error: "Too many at once. Try again in a minute." }, { status: 429 });
  const id = newId();
  try {
    await run(["SET", `i:${id}`, String(Date.now()), "EX", 60 * DAY]);
    return Response.json({ id });
  } catch {
    return Response.json({ error: "Couldn't create it. Try again." }, { status: 503 });
  }
}
