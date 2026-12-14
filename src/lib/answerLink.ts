// The answer link carries the questions inside the URL fragment (after "#"),
// which browsers never send to a server. No database, nothing stored.

import { z } from "zod";
import type { Lang } from "./engine/types";

const Payload = z.object({
  v: z.literal(1),
  l: z.enum(["en", "hinglish", "hi"]),
  t: z.string().max(120),
  q: z
    .array(z.tuple([z.string().min(1).max(300), z.array(z.string().max(80)).max(4)]))
    .min(1)
    .max(12),
});
export type AnswerPayload = z.infer<typeof Payload>;

export function toBase64Url(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeAnswerLink(origin: string, title: string, lang: Lang, qs: { text: string; options: string[] }[]) {
  const p: AnswerPayload = { v: 1, l: lang, t: title.slice(0, 120), q: qs.slice(0, 12).map((q) => [q.text.slice(0, 300), q.options.slice(0, 4).map((o) => o.slice(0, 80))]) };
  return `${origin}/answer#${toBase64Url(JSON.stringify(p))}`;
}

export function decodeAnswerLink(hash: string): AnswerPayload | null {
  try {
    const raw = hash.replace(/^#/, "");
    if (!raw || raw.length > 12_000) return null;
    const r = Payload.safeParse(JSON.parse(fromBase64Url(raw)));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export const ANSWER_WORD: Record<Lang, string> = { en: "Answer", hinglish: "Jawab", hi: "उत्तर" };

/** The text the client copies back. BriefReady reads this format when it is pasted as a reply. */
export function answersText(p: AnswerPayload, answers: string[]) {
  const lines = ["My answers (BriefReady)"];
  p.q.forEach(([q], i) => {
    const a = answers[i]?.trim();
    if (!a) return;
    lines.push(`${i + 1}. ${q}`, `${ANSWER_WORD[p.l]}: ${a.replace(/\s*\n\s*/g, " ")}`);
  });
  return lines.join("\n");
}
