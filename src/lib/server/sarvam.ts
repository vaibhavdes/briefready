// Reading screenshots and voice notes with Sarvam AI.
// Screenshots: Sarvam's document reader (a short job we wait for).
// Voice: Sarvam speech-to-text, which takes up to 30 seconds per call; the
// browser cuts longer notes into pieces first.

const BASE = "https://api.sarvam.ai";

export type Block = { text: string; x1: number; y1: number; x2: number; y2: number };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function json(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: { message?: string; code?: string } }).error;
    throw Object.assign(new Error(msg?.message ?? `Sarvam ${res.status}`), { status: res.status, code: msg?.code });
  }
  return data as Record<string, unknown>;
}

/** The text blocks of one image, top to bottom, with their place on the image (0 to 1). */
export async function readImage(file: Blob, name: string, key: string, deadline = 40_000): Promise<Block[]> {
  const H = { "api-subscription-key": key };
  const until = Date.now() + deadline;
  const fd = new FormData();
  fd.append("file", file, name);
  fd.append("output_format", "md");
  const job = await json(await fetch(`${BASE}/doc-ai/v1/job/parse`, { method: "POST", headers: H, body: fd, signal: AbortSignal.timeout(20_000) }));
  const id = String(job.job_id ?? "");
  if (!/^[\w-]{8,64}$/.test(id)) throw new Error("Sarvam didn't start reading the image.");
  let status = String(job.status ?? "pending");
  for (let n = 0; status === "pending" || status === "running"; n++) {
    if (Date.now() > until) throw Object.assign(new Error("Reading the image took too long."), { status: 504 });
    await wait(n < 4 ? 500 : 1000);
    status = String((await json(await fetch(`${BASE}/doc-ai/v1/job/${id}/status`, { headers: H, signal: AbortSignal.timeout(10_000) }))).status ?? "");
  }
  if (status !== "completed" && status !== "partially_completed") throw new Error(`Sarvam couldn't read the image (${status}).`);
  const res = (await json(await fetch(`${BASE}/doc-ai/v1/job/${id}/results?format=json`, { headers: H, signal: AbortSignal.timeout(15_000) }))) as {
    documents?: { pages?: { blocks?: { text?: string; reading_order?: number; bbox_norm?: number[] }[] }[] }[];
  };
  const blocks: Block[] = [];
  for (const page of res.documents?.[0]?.pages ?? []) {
    const sorted = [...(page.blocks ?? [])].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0));
    for (const b of sorted) {
      const [x1, y1, x2, y2] = (b.bbox_norm ?? [0, 0, 1, 1]).map(Number);
      if (typeof b.text === "string" && b.text.trim()) blocks.push({ text: b.text.slice(0, 4000), x1, y1, x2, y2 });
    }
  }
  return blocks.slice(0, 200);
}

/** The words in up to 30 seconds of audio. Hindi words in Devanagari, English words in English. */
export async function transcribe(file: Blob, name: string, key: string): Promise<{ text: string; lang: string | null }> {
  const fd = new FormData();
  fd.append("file", file, name);
  fd.append("model", "saaras:v4");
  fd.append("mode", "codemix");
  const data = await json(await fetch(`${BASE}/speech-to-text`, { method: "POST", headers: { "api-subscription-key": key }, body: fd, signal: AbortSignal.timeout(30_000) }));
  return { text: String(data.transcript ?? "").trim(), lang: typeof data.language_code === "string" ? data.language_code : null };
}
