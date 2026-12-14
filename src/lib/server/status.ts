// What the status page shows: a live check of each part, and how the last
// 24 hours of real use went. Live checks are cached for a few minutes so the
// page can't be used to run up the AI bill.

import { reviewThread } from "@/lib/engine/review";
import { EXAMPLES } from "@/lib/examples";
import { PROVIDERS } from "@/lib/providers";
import { PARTS, recent, type Part } from "./health";
import { run, storeReady } from "./store";

export type State = "ok" | "slow" | "down" | "off";
export type PartStatus = {
  part: Part;
  name: string;
  what: string;
  state: State;
  check: string;
  calls: number;
  okRate: number | null;
  p50: number | null;
  p95: number | null;
  lastOk: number | null;
  lastFail: { at: number; note: string } | null;
};

const NAMES: Record<Part, [string, string]> = {
  review: ["Reviews", "Every review, with or without AI"],
  sarvam: ["Sarvam AI", "Reads the message first"],
  groq: ["Groq", "Takes over when Sarvam is busy"],
  screenshot: ["Screenshots", "Sarvam's document reader"],
  voice: ["Voice notes", "Sarvam speech-to-text"],
  store: ["Links and mailboxes", "Answers, sign-offs and copies for other devices"],
  browser: ["Errors in browsers", "Problems reported by visitors' browsers"],
};

const cache = new Map<string, { at: number; v: [State, string] }>();
async function cached(name: string, ms: number, fn: () => Promise<[State, string]>): Promise<[State, string]> {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < ms) return hit.v;
  const v = await fn().catch((e): [State, string] => ["down", e instanceof Error ? e.message.slice(0, 80) : "failed"]);
  cache.set(name, { at: Date.now(), v });
  return v;
}

/** The rules engine on a known message: it must find the "no", the wish and the budget. */
function engineCheck(): [State, string] {
  const ex = EXAMPLES.find((e) => e.label.startsWith("Hinglish"))!;
  const t0 = Date.now();
  const r = reviewThread({ messages: [{ role: "request", text: ex.text }], projectType: null, ai: {} });
  const ms = Date.now() - t0;
  const found = (s: string, q: RegExp) => r.points.some((p) => p.status === s && q.test(p.quote));
  const ok = found("excluded", /blog/i) && found("optional", /payment/i) && found("confirmed", /20k/i);
  return ok ? ["ok", `Known message reviewed correctly in ${ms} ms`] : ["down", "The known message was reviewed wrongly"];
}

async function timed(url: string, init: RequestInit, slowMs: number): Promise<[State, string]> {
  const t0 = Date.now();
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  const ms = Date.now() - t0;
  if (res.status === 429) return ["slow", `Busy (rate limited), ${ms} ms`];
  if (!res.ok) return ["down", `Answered ${res.status} in ${ms} ms`];
  return [ms > slowMs ? "slow" : "ok", `Answered in ${ms} ms`];
}

async function live(part: Part): Promise<[State, string]> {
  switch (part) {
    case "review":
      return engineCheck();
    case "sarvam":
      if (!process.env.SARVAM_API_KEY) return ["off", "No key set"];
      return cached("sarvam", 10 * 60_000, () =>
        timed(
          `${PROVIDERS.sarvam.baseUrl}/chat/completions`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SARVAM_API_KEY}` },
            body: JSON.stringify({ model: process.env.SARVAM_MODEL || PROVIDERS.sarvam.models[0], messages: [{ role: "user", content: "Reply with OK." }], max_tokens: 5, reasoning_effort: "low" }),
          },
          6000,
        ),
      );
    case "groq":
      if (!process.env.GROQ_API_KEY) return ["off", "No key set"];
      return cached("groq", 5 * 60_000, () => timed(`${PROVIDERS.groq.baseUrl}/models`, { headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` } }, 3000));
    case "screenshot":
    case "voice":
      return process.env.SARVAM_API_KEY ? ["ok", "Checked by real use below"] : ["off", "No key set"];
    case "store":
      if (!storeReady()) return ["off", "Not set up: links fall back to copy and paste"];
      return cached("store", 60_000, async () => {
        const t0 = Date.now();
        await run(["PING"]);
        const ms = Date.now() - t0;
        return [ms > 1500 ? "slow" : "ok", `Answered in ${ms} ms`];
      });
    case "browser":
      return ["ok", "Counted below"];
  }
}

function pct(xs: number[], p: number) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

export async function statusReport(): Promise<{ at: number; parts: PartStatus[] }> {
  const day = Date.now() - 86_400_000;
  // Parts that aren't set up on this site aren't shown.
  const parts = await Promise.all(
    PARTS.filter((p) => p !== "store" || storeReady()).map(async (part): Promise<PartStatus> => {
      const [[state0, check], calls] = await Promise.all([live(part), recent(part)]);
      const today = calls.filter((c) => c.at > day);
      const oks = today.filter((c) => c.ok);
      const fails = calls.filter((c) => !c.ok);
      let state = state0;
      // Real use counts too: most of the last ten calls failing means it's down.
      const last10 = calls.slice(0, 10);
      if (part !== "browser" && state === "ok" && last10.length >= 5 && last10.filter((c) => !c.ok).length > last10.length / 2) state = "down";
      if (part === "browser") state = today.length > 20 ? "slow" : "ok";
      return {
        part,
        name: NAMES[part][0],
        what: NAMES[part][1],
        state,
        check,
        calls: today.length,
        okRate: today.length && part !== "browser" ? oks.length / today.length : null,
        p50: part === "browser" ? null : pct(oks.map((c) => c.ms), 50),
        p95: part === "browser" ? null : pct(oks.map((c) => c.ms), 95),
        lastOk: calls.find((c) => c.ok)?.at ?? null,
        lastFail: fails[0] ? { at: fails[0].at, note: fails[0].note } : null,
      };
    }),
  );
  return { at: Date.now(), parts };
}
