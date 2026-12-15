import { describe, expect, it } from "vitest";
import { readAnswerLink } from "./answerLink";
import { seal, splitInbox, unseal, withInbox, newKey } from "./inbox";
import { packPlain } from "./linkCodec";
import { cutPoints, joinShots, shotText, VOICE_RATE, wav, type Block } from "./media";
import { reviewThread } from "./engine/review";

const b = (text: string, x1: number, y1: number, x2: number, y2: number): Block => ({ text, x1, y1, x2, y2 });

// What Sarvam's document reader returned for a WhatsApp screenshot, with positions.
const WHATSAPP = [
  b("Ramesh (Gym owner)", 0.02, 0.03, 0.43, 0.08),
  b("Bhai mujhe gym ke liye website chahiye 10:15 am", 0.04, 0.16, 0.8, 0.23),
  b("5-6 pages, accha sa design. Budget 20k tak 10:15 am", 0.04, 0.27, 0.8, 0.35),
  b("Sure! My usual rate is 30k for this\n\n10:17 am ✓ ✓", 0.19, 0.39, 0.96, 0.46),
  b("Diwali se pehle chahiye. Blog nahi chahiye 🙏", 0.04, 0.5, 0.78, 0.6),
  b("10:18 am", 0.68, 0.6, 0.8, 0.64),
];

describe("screenshots", () => {
  it("reads a chat: left is the client, right is you; times, ticks and the name bar go", () => {
    const r = shotText(WHATSAPP);
    expect(r.chat).toBe(true);
    expect(r.text).toBe(
      "Client: Bhai mujhe gym ke liye website chahiye\n5-6 pages, accha sa design. Budget 20k tak\nMe: Sure! My usual rate is 30k for this\nClient: Diwali se pehle chahiye. Blog nahi chahiye 🙏",
    );
  });

  it("the review sets your own message aside and keeps the client's words", () => {
    const r = reviewThread({ messages: [{ role: "request", text: shotText(WHATSAPP).text }], projectType: null, ai: {} });
    expect(r.setAside.map((a) => a.quote)).toEqual(["Sure! My usual rate is 30k for this"]);
    expect(r.points.find((p) => p.slot === "budget")?.quote).toBe("Budget 20k tak");
    expect(r.points.find((p) => p.status === "excluded")?.quote).toBe("Blog nahi chahiye");
  });

  it("an email screenshot (no bubbles on the right) is one message", () => {
    const r = shotText([b("Hello, our coaching centre wants a website.", 0.05, 0.1, 0.95, 0.15), b("Budget is 50k. Thanks, Anita", 0.05, 0.2, 0.9, 0.25)]);
    expect(r.chat).toBe(false);
    expect(r.text).toBe("Hello, our coaching centre wants a website.\nBudget is 50k. Thanks, Anita");
  });

  it("keeps words like 'am' that are not times", () => {
    expect(shotText([b("I am", 0.05, 0.3, 0.5, 0.35), b("ok", 0.6, 0.4, 0.95, 0.45)]).text).toBe("Client: I am\nMe: ok");
  });

  it("drops date separators and the encryption notice", () => {
    const r = shotText([b("Today", 0.4, 0.2, 0.6, 0.23), b("Messages and calls are end-to-end encrypted. No one outside of this chat can read them.", 0.1, 0.25, 0.9, 0.3), b("Need a logo", 0.04, 0.35, 0.5, 0.4)]);
    expect(r.text).toBe("Need a logo");
  });

  it("joins scrolled screenshots without repeating the overlap", () => {
    expect(joinShots(["Client: a\nMe: b\nClient: c", "Me: b\nClient: c\nClient: d"])).toBe("Client: a\nMe: b\nClient: c\nClient: d");
    expect(joinShots(["Client: a", "Client: b"])).toBe("Client: a\nClient: b");
  });
});

describe("voice notes", () => {
  it("cuts long audio into pieces of at most 25 seconds, at the quietest moment", () => {
    const s = new Float32Array(VOICE_RATE * 61).map((_, i) => Math.sin(i / 7) * 0.5);
    // Silence at 23 s: the first cut should land there, not at 25 s.
    s.fill(0, VOICE_RATE * 23, VOICE_RATE * 23 + 1600);
    const cuts = cutPoints(s);
    expect(cuts[0]).toBe(0);
    expect(cuts.at(-1)).toBe(s.length);
    expect(Math.abs(cuts[1] - VOICE_RATE * 23)).toBeLessThan(1600);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i] - cuts[i - 1]).toBeLessThanOrEqual(VOICE_RATE * 25);
  });

  it("short audio is one piece", () => {
    expect(cutPoints(new Float32Array(VOICE_RATE * 10))).toEqual([0, VOICE_RATE * 10]);
  });

  it("writes a 16 kHz mono WAV", async () => {
    const w = wav(new Float32Array(VOICE_RATE));
    const v = new DataView(await w.arrayBuffer());
    expect(w.size).toBe(44 + VOICE_RATE * 2);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(22, true)).toBe(1);
  });
});

describe("links with a mailbox", () => {
  const inbox = { id: "u_PfGVIfo-Gyw5cVXG06EA", key: newKey() };

  it("adds and reads back the mailbox after the data", () => {
    const link = withInbox("https://x.in/answer#zABC", inbox);
    expect(splitInbox(new URL(link).hash)).toEqual({ data: "zABC", inbox });
    expect(splitInbox("#zABC")).toEqual({ data: "zABC", inbox: null });
    expect(splitInbox("#zABC~bad.key").inbox).toBeNull();
  });

  it("old readers still open a link that has a mailbox", async () => {
    const data = packPlain({ v: 1, l: "en", t: "Gym website", q: [["Main goal?", ["Leads"]]] });
    expect((await readAnswerLink(`#${data}~${inbox.id}.${inbox.key}`))?.t).toBe("Gym website");
  });

  it("only the key opens what was sealed", async () => {
    const sealed = await seal(inbox.key, { t: "answers", text: "Answer: Both" });
    expect(sealed).not.toContain("Both");
    expect(await unseal(inbox.key, sealed)).toEqual({ t: "answers", text: "Answer: Both" });
    await expect(unseal(newKey(), sealed)).rejects.toThrow();
  });
});
