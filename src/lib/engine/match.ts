// Finds word lists in text while forgiving the way people spell Hinglish:
// "accha", "achha", "acha" and "achchha" all reduce to the same key, as do
// "zarurat" / "jarurat" / "zaroorat" and "chahiye" / "chahie" / "chaiye".
// Matching works on words, so every hit keeps the exact character positions
// of the client's own spelling, which is what the quotes point at.

export type Word = { key: string; start: number; end: number };
export type Hit = { start: number; end: number; term: string };

const DEVANAGARI = /[ऀ-ॿ]/;

export function wordKey(raw: string): string {
  let w = raw.toLowerCase().normalize("NFC");
  if (DEVANAGARI.test(w)) {
    // Nukta and chandrabindu are often left out when typing Hindi.
    return w.replace(/़/g, "").replace(/ँ/g, "ं");
  }
  w = w.replace(/[’']/g, "");
  w = w
    .replace(/h+/g, "h")
    .replace(/ph/g, "f")
    .replace(/z/g, "j")
    .replace(/w/g, "v")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/y$/g, "i")
    .replace(/ie$/g, "iye")
    .replace(/([bcdgjkpt])h/g, "$1"); // aspirated consonants: chh, kh, dh, th…
  // Doubled letters ("accha", "jaroorat") only in longer words, so "aap" (you) stays apart from "app".
  if (raw.length >= 4) w = w.replace(/(.)\1+/g, "$1");
  // "chahiye" / "chahie" / "chaiye" / "chahye"
  w = w.replace(/^cahi?y?e$|^caiye$|^cahye$/, "cahiye");
  return w;
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}]+)?/gu;

export function words(text: string): Word[] {
  const out: Word[] = [];
  for (const m of text.matchAll(WORD)) {
    out.push({ key: wordKey(m[0]), start: m.index!, end: m.index! + m[0].length });
  }
  return out;
}

export type Phrase = { term: string; keys: string[] };

export function phrase(term: string): Phrase {
  return { term, keys: [...term.matchAll(WORD)].map((m) => wordKey(m[0])) };
}

/** Every place any of the phrases occurs, longest phrase first at each position. */
export function findPhrases(ws: Word[], phrases: Phrase[]): Hit[] {
  const sorted = [...phrases].sort((a, b) => b.keys.length - a.keys.length);
  const hits: Hit[] = [];
  let i = 0;
  while (i < ws.length) {
    let matched = 0;
    for (const p of sorted) {
      if (!p.keys.length || i + p.keys.length > ws.length) continue;
      if (p.keys.every((k, j) => ws[i + j].key === k)) {
        hits.push({ start: ws[i].start, end: ws[i + p.keys.length - 1].end, term: p.term });
        matched = p.keys.length;
        break;
      }
    }
    i += matched || 1;
  }
  return hits;
}

export function compile(terms: string[]): Phrase[] {
  return terms.map(phrase).filter((p) => p.keys.length > 0);
}
