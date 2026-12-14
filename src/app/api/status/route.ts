import { statusReport } from "@/lib/server/status";

export async function GET() {
  return Response.json(await statusReport(), { headers: { "Cache-Control": "no-store" } });
}
