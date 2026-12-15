// Health numbers for the status page: for each part, the last 200 calls with
// their time, whether they worked and how long they took. No content is kept.

import { mask } from "../engine/segment";
import { exec, flushStoreHealth, storeReady } from "./store";

export type Part = "sarvam" | "groq" | "review" | "screenshot" | "voice" | "store" | "browser";
export const PARTS: Part[] = ["review", "sarvam", "groq", "screenshot", "voice", "store", "browser"];

const g = globalThis as unknown as { __briefreadyHealth?: Map<Part, string[]> };
const local = (g.__briefreadyHealth ??= new Map());

export async function record(part: Part, ok: boolean, ms: number, note = "") {
  const line = `${Date.now()}|${ok ? 1 : 0}|${Math.round(ms)}|${mask(note).text.replace(/[|\n]/g, " ").slice(0, 80)}`;
  const l = local.get(part) ?? [];
  l.unshift(line);
  local.set(part, l.slice(0, 200));
  if (!storeReady()) return;
  try {
    await exec([["LPUSH", `h:${part}`, line], ["LTRIM", `h:${part}`, 0, 199]]);
    await flushStoreHealth();
  } catch {
    // Health numbers must never break the request they describe.
  }
}

export type Call = { at: number; ok: boolean; ms: number; note: string };

export async function recent(part: Part): Promise<Call[]> {
  let lines = local.get(part) ?? [];
  if (storeReady()) {
    try {
      if (part === "store") await flushStoreHealth();
      lines = ((await exec([["LRANGE", `h:${part}`, 0, 199]]))[0] as string[]) ?? lines;
    } catch {}
  }
  return lines.map((l: string) => {
    const [at, ok, ms, ...note] = l.split("|");
    return { at: Number(at), ok: ok === "1", ms: Number(ms), note: note.join("|") } as Call;
  });
}
