// Turns what Sarvam read from a screenshot into text BriefReady can review,
// and cuts long voice notes into pieces short enough to send.
// Nothing here is final: the text goes into the message box, where the
// freelancer checks the words and who said what before reviewing.

export type Block = { text: string; x1: number; y1: number; x2: number; y2: number };

// Times, ticks, "edited", day separators and other phone furniture.
const TIME = /(?:^|\s)\d{1,2}[:.]\d{2}\s*(?:[ap]\.?\s?m\.?)?\s*(?:[✓✔√]\s*){0,2}$/i;
const TICKS = /\s*(?:[✓✔√]\s*){1,2}$/;
const ONLY_FURNITURE =
  /^(?:\d{1,2}[:.]\d{2}\s*(?:[ap]\.?\s?m\.?)?\s*(?:[✓✔√]\s*){0,2}|today|yesterday|aaj|kal|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*|\d{1,2}\s+[a-z]{3,9}(?:\s+\d{4})?|[a-z]{3,9}\s+\d{1,2},?\s*(?:\d{4})?|edited|this message was deleted|messages and calls are end-to-end encrypted.*|.*\bend-to-end encrypted\b.*|typing…?|online|last seen.*|\d+\s+unread messages?|message|type a message)$/i;

function clean(t: string) {
  return t
    .split("\n")
    .map((l) => l.replace(TICKS, "").replace(TIME, "").replace(/\s+/g, " ").trim())
    .filter((l) => l && !ONLY_FURNITURE.test(l))
    .join(" ")
    .trim();
}

export type ReadShot = { text: string; chat: boolean; client: number; me: number };

/**
 * One screenshot's blocks as text. When bubbles sit on both sides, it reads as
 * a chat: left is the client, right is you, as WhatsApp, Telegram and
 * Instagram show it. Otherwise the text is joined as one message.
 */
export function shotText(blocks: Block[]): ReadShot {
  const kept = blocks
    .map((b) => ({ ...b, text: clean(b.text) }))
    .filter((b) => b.text)
    // The bar at the very top holds the contact's name, not a message.
    .filter((b, i, all) => !(i === 0 && b.y2 < 0.1 && b.text.length < 40 && all.length > 2));
  const side = (b: Block) => {
    const mid = (b.x1 + b.x2) / 2;
    if (b.x1 > 0.12 && b.x2 > 0.85 && mid > 0.55) return "me";
    if (b.x1 < 0.12 && mid < 0.5) return "client";
    if (b.x1 < 0.12 && b.x2 < 0.9) return "client";
    return "unknown";
  };
  const sides = kept.map(side);
  const me = sides.filter((s) => s === "me").length;
  const client = sides.filter((s) => s === "client").length;
  const chat = me > 0 && client > 0;
  if (!chat) return { text: kept.map((b) => b.text).join("\n"), chat: false, client: kept.length, me: 0 };
  const lines: string[] = [];
  kept.forEach((b, i) => {
    const who = sides[i] === "me" ? "Me" : "Client";
    const prev = lines.at(-1);
    if (prev?.startsWith(`${who}: `)) lines[lines.length - 1] = `${prev}\n${b.text}`;
    else lines.push(`${who}: ${b.text}`);
  });
  return { text: lines.join("\n"), chat: true, client, me };
}

/** Several screenshots of one chat, in order, with overlapping lines removed. */
export function joinShots(parts: string[]) {
  const out: string[] = [];
  for (const p of parts) {
    const lines = p.split("\n");
    // A scrolled screenshot repeats the last bubbles of the one before.
    let skip = 0;
    for (let n = Math.min(lines.length, out.length); n > 0; n--) {
      if (out.slice(-n).join("\n") === lines.slice(0, n).join("\n")) {
        skip = n;
        break;
      }
    }
    out.push(...lines.slice(skip));
  }
  return out.join("\n").trim();
}

// ---- Voice notes ----

export const VOICE_RATE = 16_000;
export const PIECE_SECONDS = 25;
export const MAX_VOICE_SECONDS = 600;

/** 16-bit mono WAV for one piece of audio. */
export function wav(samples: Float32Array, rate = VOICE_RATE) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

/**
 * Where to cut: every 25 seconds or so, moved to the quietest moment nearby so
 * a word isn't cut in half.
 */
export function cutPoints(samples: Float32Array, rate = VOICE_RATE, piece = PIECE_SECONDS) {
  const cuts = [0];
  const win = Math.round(rate * 0.05);
  while (samples.length - cuts.at(-1)! > piece * rate) {
    const target = cuts.at(-1)! + piece * rate;
    let best = target;
    let bestE = Infinity;
    for (let at = target - 3 * rate; at <= target; at += win) {
      let e = 0;
      for (let i = at; i < at + win && i < samples.length; i++) e += samples[i] * samples[i];
      if (e < bestE) [bestE, best] = [e, at];
    }
    cuts.push(best);
  }
  cuts.push(samples.length);
  return cuts;
}
