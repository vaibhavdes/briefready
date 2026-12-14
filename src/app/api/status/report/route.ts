import { z } from "zod";
import { record } from "@/lib/server/health";
import { overLimit } from "@/lib/server/limit";

// A visitor's browser reports a script error: only the kind and page, never what they typed.
export async function POST(request: Request) {
  if (overLimit("report", request, 5)) return new Response(null, { status: 204 });
  const b = z.object({ page: z.string().max(40), kind: z.string().max(80) }).safeParse(await request.json().catch(() => null));
  if (b.success) await record("browser", false, 0, `${b.data.page}: ${b.data.kind}`);
  return new Response(null, { status: 204 });
}
