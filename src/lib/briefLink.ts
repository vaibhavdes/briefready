// A read-only copy of the brief inside the link itself (after "#"), like the
// answer link: browsers never send that part to a server, so nothing is stored.

import { z } from "zod";
import { fromBase64Url, toBase64Url } from "./answerLink";
import type { buildBrief, Source } from "./brief";

const Field = z.tuple([z.string().max(60), z.string().max(600), z.enum(["client", "you", "tbc"]), z.array(z.string().max(160)).max(3)]);
const Payload = z.object({
  v: z.literal(1),
  t: z.string().max(140),
  n: z.number().int().min(1).max(99),
  f: z.array(Field).max(20),
  r: z.array(z.tuple([z.string().max(140), z.enum(["client", "you", "tbc"])])).max(40),
});
export type BriefPayload = z.infer<typeof Payload>;
export type SharedField = { label: string; value: string; source: Source; quotes: string[] };

export function encodeBriefLink(origin: string, b: ReturnType<typeof buildBrief>, version: number) {
  const p: BriefPayload = {
    v: 1,
    t: b.title.slice(0, 140),
    n: Math.min(99, Math.max(1, version)),
    f: b.fields.slice(0, 20).map((f) => [f.label.slice(0, 60), f.value.slice(0, 600), f.source, f.quotes.slice(0, 3).map((q) => q.slice(0, 160))]),
    r: b.rows.slice(0, 40).map((x) => [x.text.slice(0, 140), x.source]),
  };
  return `${origin}/brief#${toBase64Url(JSON.stringify(p))}`;
}

export function decodeBriefLink(hash: string): BriefPayload | null {
  try {
    const raw = hash.replace(/^#/, "");
    if (!raw || raw.length > 30_000) return null;
    const r = Payload.safeParse(JSON.parse(fromBase64Url(raw)));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
