import { ID, run, storeReady } from "@/lib/server/store";

// A sign-off receipt: which version and check code were agreed to, and when, by the server's clock.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!storeReady() || !ID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const [raw] = await run(["GET", `s:${id}`]);
    if (!raw) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json(JSON.parse(String(raw)), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}
