import { z } from "zod";
import { overLimit } from "@/lib/server/limit";
import { DAY, ID, run, storeReady } from "@/lib/server/store";
import { hashOf, MAX_SAVED } from "@/lib/server/saved";

type Row = { d: string; w: string; at: number };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!storeReady() || !ID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  if (overLimit("saved-read", request, 60)) return Response.json({ error: "Too many requests" }, { status: 429 });
  try {
    const [raw] = await run(["GET", `r:${id}`]);
    if (!raw) return Response.json({ error: "This copy has expired or was deleted." }, { status: 404 });
    const row = JSON.parse(String(raw)) as Row;
    return Response.json({ d: row.d, at: row.at }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}

async function owned(id: string, w: string): Promise<Row | null> {
  const [raw] = await run(["GET", `r:${id}`]);
  if (!raw) return null;
  const row = JSON.parse(String(raw)) as Row;
  return row.w === hashOf(w) ? row : null;
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!storeReady() || !ID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  if (overLimit("saved-write", request, 60)) return Response.json({ error: "Too many requests" }, { status: 429 });
  const body = z.object({ w: z.string().max(40), d: z.string().min(10).max(MAX_SAVED) }).safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    if (!(await owned(id, body.data.w))) return Response.json({ error: "Not found" }, { status: 404 });
    const at = Date.now();
    await run(["SET", `r:${id}`, JSON.stringify({ d: body.data.d, w: hashOf(body.data.w), at }), "EX", 30 * DAY]);
    return Response.json({ at });
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const w = new URL(request.url).searchParams.get("w") ?? "";
  if (!storeReady() || !ID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    if (await owned(id, w)) await run(["DEL", `r:${id}`]);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}
