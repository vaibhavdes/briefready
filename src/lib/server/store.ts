// A small key-value store for things that must outlive one browser: encrypted
// copies of a review, the client's answers and sign-offs, and health numbers.
// Production uses Upstash Redis over HTTPS. Tests and local runs can use memory.
// Everything a browser sends here is encrypted in that browser first, so the
// store holds ciphertext it can't read.

type Cmd = (string | number)[];

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
const memoryAllowed = process.env.BRIEFREADY_MEMORY_STORE === "1" || process.env.NODE_ENV === "development";

export const storeReady = () => Boolean(url && token) || memoryAllowed;

// Memory store: one process only, so it is for tests and local runs. Kept on
// globalThis so every route in the process shares it.
const g = globalThis as unknown as { __briefreadyMem?: Map<string, { v: string | string[]; exp: number }> };
const mem = (g.__briefreadyMem ??= new Map());
function memGet(k: string) {
  const e = mem.get(k);
  if (!e) return null;
  if (e.exp && e.exp < Date.now()) return mem.delete(k), null;
  return e;
}
function memRun(c: Cmd): unknown {
  const [op, k, ...a] = c.map(String);
  const e = memGet(k);
  switch (op.toUpperCase()) {
    case "GET":
      return typeof e?.v === "string" ? e.v : null;
    case "SET": {
      if (a.includes("NX") && e) return null;
      const ex = a.indexOf("EX");
      mem.set(k, { v: a[0], exp: ex >= 0 ? Date.now() + Number(a[ex + 1]) * 1000 : 0 });
      return "OK";
    }
    case "EXPIRE":
      if (e) e.exp = Date.now() + Number(a[0]) * 1000;
      return e ? 1 : 0;
    case "RPUSH":
    case "LPUSH": {
      const list = Array.isArray(e?.v) ? e!.v : [];
      if (op.toUpperCase() === "RPUSH") list.push(...a);
      else list.unshift(...a.reverse());
      mem.set(k, { v: list, exp: e?.exp ?? 0 });
      return list.length;
    }
    case "LTRIM": {
      if (!Array.isArray(e?.v)) return "OK";
      const s = Number(a[0]);
      const end = Number(a[1]);
      e!.v = e!.v.slice(s, end < 0 ? e!.v.length + end + 1 : end + 1);
      return "OK";
    }
    case "LRANGE": {
      if (!Array.isArray(e?.v)) return [];
      const s = Number(a[0]);
      const end = Number(a[1]);
      return e!.v.slice(s, end < 0 ? e!.v.length + end + 1 : end + 1);
    }
    case "LLEN":
      return Array.isArray(e?.v) ? e!.v.length : 0;
    case "INCR": {
      const n = Number(typeof e?.v === "string" ? e.v : 0) + 1;
      mem.set(k, { v: String(n), exp: e?.exp ?? 0 });
      return n;
    }
    case "DEL":
      return mem.delete(k) ? 1 : 0;
    case "PING":
      return "PONG";
  }
  throw new Error(`memory store: ${op} not supported`);
}

/** Runs several commands in one round trip and returns each result. Each call is counted for the status page. */
export async function run(...cmds: Cmd[]): Promise<unknown[]> {
  const t0 = Date.now();
  try {
    const out = await exec(cmds);
    count(true, Date.now() - t0, "");
    return out;
  } catch (e) {
    count(false, Date.now() - t0, e instanceof Error ? e.message.slice(0, 60) : "failed");
    throw e;
  }
}

// The store's own health is written without being counted, so counting can't loop.
const gh = globalThis as unknown as { __briefreadyStoreCalls?: { lines: string[]; flushed: number } };
const calls = (gh.__briefreadyStoreCalls ??= { lines: [], flushed: 0 });
function count(ok: boolean, ms: number, note: string) {
  calls.lines.unshift(`${Date.now()}|${ok ? 1 : 0}|${Math.round(ms)}|${note.replace(/[|\n]/g, " ")}`);
  calls.lines.length = Math.min(calls.lines.length, 50);
  if (calls.lines.length >= 5 || Date.now() - calls.flushed > 30_000) void flushStoreHealth();
}
/** Writes the store's counted calls to the health list. */
export async function flushStoreHealth() {
  if (!calls.lines.length) return;
  const lines = calls.lines.splice(0);
  calls.flushed = Date.now();
  await exec([["LPUSH", "h:store", ...lines.reverse()], ["LTRIM", "h:store", 0, 199]]).catch(() => {});
}

export async function exec(cmds: Cmd[]): Promise<unknown[]> {
  if (!url || !token) {
    if (!memoryAllowed) throw new Error("No store configured");
    return cmds.map(memRun);
  }
  const res = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`store ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((x) => {
    if (x.error) throw new Error(x.error);
    return x.result;
  });
}

export const DAY = 86_400;

/** A random id that can't be guessed: 128 bits, base64url. */
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Buffer.from(b).toString("base64url");
}

export const ID = /^[A-Za-z0-9_-]{22}$/;
