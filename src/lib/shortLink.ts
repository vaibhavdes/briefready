// Short links for clients. The long link keeps everything in its "#" part; here that part is
// encrypted in the browser, stored by id, and the new link carries only "#s.<id>.<key>".
// Browsers never send the "#" part to a server, so the server can't read what it stores.
// If anything fails, the long link is used as it is.

import { seal, unseal } from "./inbox";
import { toBase64Url } from "./linkCodec";

const SHORT = /^#?s\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/;
const made = new Map<string, Promise<string>>();

async function make(link: string): Promise<string> {
  try {
    const u = new URL(link);
    if (u.hash.length < 2) return link;
    const key = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
    const res = await fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ d: await seal(key, u.hash.slice(1)) }) });
    if (!res.ok) throw new Error(String(res.status));
    const { id } = await res.json();
    if (!/^[A-Za-z0-9_-]{22}$/.test(id)) throw new Error("bad id");
    return `${u.origin}${u.pathname}#s.${id}.${key}`;
  } catch {
    made.delete(link);
    return link;
  }
}

/** The same link, short. The same long link gives the same short one while the page is open. */
export function shorten(link: string): Promise<string> {
  let p = made.get(link);
  if (!p) {
    p = make(link);
    made.set(link, p);
  }
  return p;
}

export const isShort = (hash: string) => SHORT.test(hash);

/** The long "#" part behind a short link; any other hash comes back as it is. Null if it has expired. */
export async function expandHash(hash: string): Promise<string | null> {
  const m = hash.match(SHORT);
  if (!m) return hash;
  try {
    const res = await fetch(`/api/link/${m[1]}`, { cache: "no-store" });
    if (!res.ok) return null;
    const { d } = await res.json();
    return `#${await unseal<string>(m[2], d)}`;
  } catch {
    return null;
  }
}
