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
    // Double quotes are dropped, and spaces around a dash don't count:
    // the AI often writes "premium look - fast" for “premium” look—fast.
    if (ch === '"') continue;
    if (ch === "-" && norm.endsWith(" ")) {
      norm = norm.slice(0, -1);
      map.pop();
    }
    if (/\s/.test(ch) && norm.endsWith("-")) continue;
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
  // A quote must start and end on word edges: "pre" is not in "premium".
  const W = /[\p{L}\p{N}]/u;
  for (let idx = norm.indexOf(q); idx !== -1; idx = norm.indexOf(q, idx + 1)) {
    const start = map[idx];
    const end = map[idx + q.length - 1] + 1;
    const cut = (W.test(q[0]) && W.test(source[start - 1] ?? "")) || (W.test(q.at(-1)!) && W.test(source[end] ?? ""));
    if (!cut) return { start, end };
  }
  return null;
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// Indian and international numbers: 10+ digits, allowing spaces, dashes and a leading +.
const PHONE = /(?<![\w])(?:\+?\d[\d\s-]{8,}\d)(?![\w])/g;
// Landlines with the area code in brackets: "(022) 2345 6789".
const LANDLINE = /\(\s*0?\d{2,4}\s*\)[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g;
// UPI IDs have no dot after the @: "ramesh@okaxis", "98xxxxxx@ybl".
const UPI = /(?<![\w.@-])[\w.-]{2,}@(?:ok[a-z]+|ybl|ibl|axl|paytm|upi|apl|yapl|sbi|icici|hdfcbank|axisbank|kotak|barodampay|aubank|freecharge|jupiteraxis|slice|fam|ptyes|ptaxis|pthdfc|ptsbi|wa[a-z]+)\b(?![.@-]?\w)/gi;

export function maskContacts(text: string): { text: string; count: number } {
  let count = 0;
  const out = text
    .replace(EMAIL, () => {
      count++;
      return "[email hidden]";
    })
    .replace(UPI, () => {
      count++;
      return "[UPI hidden]";
    })
    .replace(LANDLINE, () => {
      count++;
      return "[phone hidden]";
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
