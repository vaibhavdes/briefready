// The answer link carries the questions inside the URL fragment (after "#"),
// which browsers never send to a server. shortLink.ts turns it into a short one.

import { z } from "zod";
import type { Lang } from "./engine/types";
import { pack, packPlain, unpack, unpackPlain } from "./linkCodec";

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

function payload(title: string, lang: Lang, qs: { text: string; options: string[] }[]): AnswerPayload {
  return { v: 1, l: lang, t: title.slice(0, 120), q: qs.slice(0, 12).map((q) => [q.text.slice(0, 300), q.options.slice(0, 4).map((o) => o.slice(0, 80))]) };
}

export function encodeAnswerLink(origin: string, title: string, lang: Lang, qs: { text: string; options: string[] }[]) {
  return `${origin}/answer#${packPlain(payload(title, lang, qs))}`;
}

/** The same link, compressed to about half the length. */
export async function makeAnswerLink(origin: string, title: string, lang: Lang, qs: { text: string; options: string[] }[]) {
  return `${origin}/answer#${await pack(payload(title, lang, qs))}`;
}

export function decodeAnswerLink(hash: string): AnswerPayload | null {
  try {
    const raw = hash.replace(/^#/, "").split("~")[0];
    if (!raw || raw.length > 12_000) return null;
    const r = Payload.safeParse(unpackPlain(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** Reads both plain and compressed links. */
export async function readAnswerLink(hash: string): Promise<AnswerPayload | null> {
  try {
    const raw = hash.replace(/^#/, "").split("~")[0];
    if (!raw || raw.length > 12_000) return null;
    const r = Payload.safeParse(await unpack(raw));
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
