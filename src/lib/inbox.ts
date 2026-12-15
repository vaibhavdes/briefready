// Encryption for what goes through BriefReady's server: copies of a review,
// the client's answers and sign-offs. The key is made in the browser and
// travels only in the "#" part of a link, which browsers never send to a
// server, so the server stores text it can't read.

import { fromBase64Url, pack, toBase64Url, unpack } from "./linkCodec";

export type Inbox = { id: string; key: string };
export type InboxEvent =
  | { t: "answers"; text: string }
  | { t: "agreed"; version: number; code: string; name: string; title: string };
export type Arrived = InboxEvent & { n: number; at: number; receipt?: string };

export function newKey() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function aes(key: string) {
  return crypto.subtle.importKey("raw", fromBase64Url(key) as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(key: string, data: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(await pack(data));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(key), plain));
  return `${toBase64Url(iv)}.${toBase64Url(ct)}`;
}

export async function unseal<T>(key: string, sealed: string): Promise<T> {
  const [iv, ct] = sealed.split(".");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64Url(iv) as BufferSource }, await aes(key), fromBase64Url(ct) as BufferSource);
  return (await unpack(new TextDecoder().decode(plain))) as T;
}

const ID = /^[A-Za-z0-9_-]{22}$/;
const KEY = /^[A-Za-z0-9_-]{43}$/;

/** Adds the mailbox to a link: "~id.key" after the data, still inside the "#" part. */
export function withInbox(link: string, inbox: Inbox | null | undefined) {
  return inbox ? `${link}~${inbox.id}.${inbox.key}` : link;
}

/** Splits a link's "#" part into its data and its mailbox, if it has one. */
export function splitInbox(hash: string): { data: string; inbox: Inbox | null } {
  const raw = hash.replace(/^#/, "");
  const at = raw.indexOf("~");
  if (at === -1) return { data: raw, inbox: null };
  const [id, key] = raw.slice(at + 1).split(".");
  return { data: raw.slice(0, at), inbox: ID.test(id ?? "") && KEY.test(key ?? "") ? { id, key } : null };
}

export async function createInbox(): Promise<Inbox | null> {
  try {
    const res = await fetch("/api/inbox", { method: "POST" });
    if (!res.ok) return null;
    const { id } = await res.json();
    return ID.test(id) ? { id, key: newKey() } : null;
  } catch {
    return null;
  }
}

export async function sendToInbox(inbox: Inbox, ev: InboxEvent): Promise<{ at: number; receipt?: string }> {
  const body: Record<string, unknown> = { d: await seal(inbox.key, ev) };
  if (ev.t === "agreed") {
    body.receipt = { version: ev.version, code: ev.code };
    body.rd = await seal(inbox.key, { name: ev.name, title: ev.title });
  }
  const res = await fetch(`/api/inbox/${inbox.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Couldn't send.");
  return data;
}

/** New replies; "gone" when the mailbox has expired or no longer exists; null if it couldn't be checked. */
export async function readInbox(inbox: Inbox, after: number): Promise<Arrived[] | "gone" | null> {
  try {
    const res = await fetch(`/api/inbox/${inbox.id}?after=${after}`, { cache: "no-store" });
    if (!res.ok) return res.status === 404 ? "gone" : null;
    const { events } = (await res.json()) as { events: { n: number; at: number; d: string; receipt?: string }[] };
    const out: Arrived[] = [];
    for (const e of events) {
      try {
        out.push({ ...(await unseal<InboxEvent>(inbox.key, e.d)), n: e.n, at: e.at, receipt: e.receipt });
      } catch {
        // Not sealed with this key: ignore it.
      }
    }
    return out;
  } catch {
    return null;
  }
}

export function receiptLink(origin: string, receipt: string, key: string) {
  return `${origin}/receipt#${receipt}.${key}`;
}

export function when(at: number) {
  return new Date(at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) + " IST";
}
