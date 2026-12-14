// Packs data into the "#" part of a link. Browsers never send that part to a
// server, so the answer and brief links need no database. Compressed links
// start with "z" and are about half as long; plain ones are read too.

export function toBase64Url(bytes: Uint8Array) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const canZip = () => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export function packPlain(data: unknown) {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(data)));
}

export async function pack(data: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (!canZip()) return toBase64Url(bytes);
  try {
    return "z" + toBase64Url(await through(bytes, new CompressionStream("deflate-raw")));
  } catch {
    return toBase64Url(bytes);
  }
}

export function unpackPlain(raw: string): unknown {
  return JSON.parse(new TextDecoder().decode(fromBase64Url(raw)));
}

export async function unpack(raw: string): Promise<unknown> {
  if (!raw.startsWith("z")) return unpackPlain(raw);
  if (!canZip()) throw new Error("This browser can't open compressed links.");
  return JSON.parse(new TextDecoder().decode(await through(fromBase64Url(raw.slice(1)), new DecompressionStream("deflate-raw"))));
}
