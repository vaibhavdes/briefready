// Normalising text so a quote still matches when only spacing, case,
// curly quotes or dashes differ. Everything else must match exactly.

const CHAR_MAP: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
  " ": " ",
};

function normaliseWithMap(input: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < input.length; i++) {
    let ch = CHAR_MAP[input[i]] ?? input[i];
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      ch = " ";
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
    }
    norm += ch.toLowerCase();
    map.push(i);
  }
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

export function normalise(input: string): string {
  return normaliseWithMap(input).norm;
}

/**
 * Finds a quote inside the source text and returns its position in the
 * original string, or null if the quote isn't really there.
 */
export function locateQuote(source: string, quote: string): { start: number; end: number } | null {
  const q = normalise(quote).replace(/^["'.,\s]+|["'.,\s]+$/g, "");
  if (q.length < 2) return null;
  const { norm, map } = normaliseWithMap(source);
  const idx = norm.indexOf(q);
  if (idx === -1) return null;
  return { start: map[idx], end: map[idx + q.length - 1] + 1 };
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// Indian and international numbers: 10+ digits, allowing spaces, dashes and a leading +.
const PHONE = /(?<![\w])(?:\+?\d[\d\s-]{8,}\d)(?![\w])/g;

export function maskContacts(text: string): { text: string; count: number } {
  let count = 0;
  const out = text
    .replace(EMAIL, () => {
      count++;
      return "[email hidden]";
    })
    .replace(PHONE, (m) => {
      if (m.replace(/\D/g, "").length < 10) return m;
      count++;
      return "[phone hidden]";
    });
  return { text: out, count };
}

export function overlaps(a: { start: number; end: number }, b: { start: number; end: number }) {
  return a.start < b.end && b.start < a.end;
}

export function sentenceBounds(text: string, pos: number): { start: number; end: number } {
  const before = text.slice(0, pos);
  const s = Math.max(before.lastIndexOf("."), before.lastIndexOf("!"), before.lastIndexOf("?"), before.lastIndexOf("\n"));
  const afterIdx = text.slice(pos).search(/[.!?\n]/);
  return { start: s + 1, end: afterIdx === -1 ? text.length : pos + afterIdx };
}
