import { afterEach, describe, expect, it, vi } from "vitest";
import { expandHash, isShort, shorten } from "./shortLink";

describe("short links", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("a long link becomes short, and opens back to the same content; the server only sees ciphertext", async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/link") {
        const id = "A".repeat(21) + String(stored.size);
        stored.set(id, JSON.parse(String(init!.body)).d);
        return new Response(JSON.stringify({ id }));
      }
      const d = stored.get(url.split("/").pop()!);
      return d ? new Response(JSON.stringify({ d })) : new Response("{}", { status: 404 });
    });
    const long = `https://x.test/answer#${"z".repeat(900)}~${"B".repeat(22)}.${"C".repeat(43)}`;
    const short = await shorten(long);
    expect(short.length).toBeLessThan(80);
    expect(isShort(new URL(short).hash)).toBe(true);
    expect(await shorten(long)).toBe(short);
    expect([...stored.values()][0]).not.toContain("zzzz");
    expect(await expandHash(new URL(short).hash)).toBe(new URL(long).hash);
    expect(await expandHash("#s." + "D".repeat(22) + "." + "E".repeat(22))).toBeNull();
    expect(await expandHash("#zABC")).toBe("#zABC");
  });

  it("falls back to the long link when it can't be saved", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
    const long = "https://x.test/brief#zSomething~id.key";
    expect(await shorten(long)).toBe(long);
  });
});
