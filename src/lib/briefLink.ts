// A read-only copy of the brief inside the link itself (after "#"), like the
// answer link: browsers never send that part to a server. shortLink.ts makes it short.

import { z } from "zod";
import { pack, packPlain, unpack, unpackPlain } from "./linkCodec";
import type { buildBrief } from "./brief";

const Field = z.tuple([z.string().max(60), z.string().max(600), z.enum(["client", "you", "tbc"]), z.array(z.string().max(160)).max(3)]);
const Payload = z.object({
  v: z.literal(1),
  t: z.string().max(140),
  n: z.number().int().min(1).max(99),
  f: z.array(Field).max(20),
  r: z.array(z.tuple([z.string().max(140), z.enum(["client", "you", "tbc"])])).max(40),
});
export type BriefPayload = z.infer<typeof Payload>;

function payload(b: ReturnType<typeof buildBrief>, version: number): BriefPayload {
  return {
    v: 1,
    t: b.title.slice(0, 140),
    n: Math.min(99, Math.max(1, version)),
    f: b.fields.slice(0, 20).map((f) => [f.label.slice(0, 60), f.value.slice(0, 600), f.source, f.quotes.slice(0, 3).map((q) => q.slice(0, 160))]),
    r: b.rows.slice(0, 40).map((x) => [x.text.slice(0, 140), x.source]),
  };
}

export function encodeBriefLink(origin: string, b: ReturnType<typeof buildBrief>, version: number) {
  return `${origin}/brief#${packPlain(payload(b, version))}`;
}

/** The same link, compressed to about half the length. */
export async function makeBriefLink(origin: string, b: ReturnType<typeof buildBrief>, version: number) {
  return `${origin}/brief#${await pack(payload(b, version))}`;
}

export function decodeBriefLink(hash: string): BriefPayload | null {
  try {
    const raw = hash.replace(/^#/, "").split("~")[0];
    if (!raw || raw.length > 30_000) return null;
    const r = Payload.safeParse(unpackPlain(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** Reads both plain and compressed links. */
export async function readBriefLink(hash: string): Promise<BriefPayload | null> {
  try {
    const raw = hash.replace(/^#/, "").split("~")[0];
    if (!raw || raw.length > 30_000) return null;
    const r = Payload.safeParse(await unpack(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** A short code for exactly this brief: any change to it gives a different code. */
export async function briefCode(p: Pick<BriefPayload, "t" | "n" | "f" | "r">) {
  const bytes = new TextEncoder().encode(JSON.stringify([p.t, p.n, p.f, p.r]));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = [...hash.slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4)}`;
}

export function briefPayload(b: ReturnType<typeof buildBrief>, version: number) {
  return payload(b, version);
}

/** The message the client sends back to agree. BriefReady recognises it when pasted as a reply. */
export function agreementText(p: Pick<BriefPayload, "t" | "n">, code: string) {
  return `I agree with "${p.t}", version ${p.n}. Check code: ${code}`;
}

export function readAgreement(text: string): { version: number; code: string } | null {
  const m = text.match(/\bversion (\d{1,2})\b[\s\S]*?\bcheck code:?\s*([0-9A-F]{4}-[0-9A-F]{4})\b/i);
  return m ? { version: Number(m[1]), code: m[2].toUpperCase() } : null;
}
