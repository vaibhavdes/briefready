import { overLimit } from "@/lib/server/limit";
import { ID, run, storeReady } from "@/lib/server/store";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!storeReady() || !ID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  if (overLimit("link-read", request, 60)) return Response.json({ error: "Too many requests" }, { status: 429 });
  try {
    const [d] = await run(["GET", `l:${id}`]);
    if (!d) return Response.json({ error: "This link has expired." }, { status: 404 });
    return Response.json({ d: String(d) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}
