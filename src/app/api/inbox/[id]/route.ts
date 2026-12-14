import { z } from "zod";
import { overLimit } from "@/lib/server/limit";
import { DAY, ID, newId, run, storeReady } from "@/lib/server/store";

const MAX_EVENTS = 40;
const Post = z.object({
  d: z.string().min(10).max(40_000),
  // A sign-off asks the server for a receipt: the version and check code are kept with the server's own time.
  receipt: z.object({ version: z.number().int().min(1).max(99), code: z.string().regex(/^[0-9A-F]{4}-[0-9A-F]{4}$/) }).optional(),
  // The client's name, encrypted, for the receipt page.
  rd: z.string().max(4000).optional(),
});

type Event = { n: number; at: number; d: string; receipt?: string };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!storeReady() || !ID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  if (overLimit("inbox-read", request, 60)) return Response.json({ error: "Too many requests" }, { status: 429 });
  const after = Number(new URL(request.url).searchParams.get("after") ?? 0) || 0;
  try {
    const [exists, list] = await run(["GET", `i:${id}`], ["LRANGE", `e:${id}`, 0, -1]);
    if (!exists) return Response.json({ error: "Not found" }, { status: 404 });
    const events = ((list as string[]) ?? []).map((x) => JSON.parse(x) as Event).filter((e) => e.n > after);
    return Response.json({ events }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!storeReady() || !ID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  if (overLimit("inbox-send", request, 10)) return Response.json({ error: "Too many at once. Try again in a minute." }, { status: 429 });
  const body = Post.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    const [exists, count] = await run(["GET", `i:${id}`], ["LLEN", `e:${id}`]);
    if (!exists) return Response.json({ error: "This link has expired. Ask for a new one." }, { status: 404 });
    if (Number(count) >= MAX_EVENTS) return Response.json({ error: "This link has had too many replies. Ask for a new one." }, { status: 409 });
    const at = Date.now();
    const ev: Event = { n: Number(await run(["INCR", `n:${id}`]).then((r) => r[0])), at, d: body.data.d };
    if (body.data.receipt) {
      ev.receipt = newId();
      await run(["SET", `s:${ev.receipt}`, JSON.stringify({ ...body.data.receipt, at, d: body.data.rd ?? "" }), "EX", 365 * DAY]);
    }
    await run(["RPUSH", `e:${id}`, JSON.stringify(ev)], ["EXPIRE", `e:${id}`, 60 * DAY], ["EXPIRE", `n:${id}`, 60 * DAY], ["EXPIRE", `i:${id}`, 60 * DAY]);
    return Response.json({ n: ev.n, at, receipt: ev.receipt });
  } catch {
    return Response.json({ error: "Couldn't send. Try again, or copy your message instead." }, { status: 503 });
  }
}
