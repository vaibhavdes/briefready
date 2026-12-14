"use client";

// Screenshot and voice-note input. What Sarvam reads goes into the message box
// for the freelancer to check, never straight into a review.

import { useEffect, useRef, useState } from "react";
import { joinShots, MAX_VOICE_SECONDS, shotText, VOICE_RATE, cutPoints, wav, type Block } from "@/lib/media";

export type Source = "screenshot" | "voice";
type Props = {
  onText: (text: string, from: Source, note: string) => void;
  disabled?: boolean;
  /** The freelancer's own Sarvam key, when they use one. */
  ownKey?: string;
  compact?: boolean;
  /** A screenshot pasted into the text box. */
  pasted?: { files: File[]; n: number } | null;
};

async function send(path: string, file: Blob, name: string, ownKey?: string) {
  const fd = new FormData();
  fd.append("file", file, name);
  fd.append("name", name);
  if (ownKey) fd.append("key", ownKey);
  const res = await fetch(path, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "That didn't work. Try again, or type the message.");
  return data;
}

// Big phone screenshots are made smaller first; text stays sharp at 1600 pixels wide.
async function shrink(file: File): Promise<Blob> {
  if (file.size < 2_500_000 && file.type !== "image/webp" && file.type !== "image/heic") return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / img.width);
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("canvas"))), "image/jpeg", 0.9));
  } catch {
    return file;
  }
}

/** Audio as 16 kHz mono pieces of about 25 seconds, cut at quiet moments. */
async function pieces(file: Blob): Promise<Blob[] | null> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx || typeof OfflineAudioContext === "undefined") return null;
  const ctx = new Ctx();
  let audio: AudioBuffer;
  try {
    audio = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    return null;
  } finally {
    ctx.close().catch(() => {});
  }
  if (audio.duration > MAX_VOICE_SECONDS) throw new Error(`That voice note is ${Math.round(audio.duration / 60)} minutes long. Send up to ${MAX_VOICE_SECONDS / 60} minutes at a time.`);
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * VOICE_RATE)), VOICE_RATE);
  const src = off.createBufferSource();
  src.buffer = audio;
  src.connect(off.destination);
  src.start();
  const samples = (await off.startRendering()).getChannelData(0);
  const cuts = cutPoints(samples);
  return cuts.slice(1).map((end, i) => wav(samples.slice(cuts[i], end)));
}

export default function MediaInput({ onText, disabled, ownKey, compact, pasted }: Props) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [recording, setRecording] = useState<{ rec: MediaRecorder; started: number } | null>(null);
  const [secs, setSecs] = useState(0);
  const shots = useRef<HTMLInputElement>(null);
  const voice = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      setSecs(Math.floor((Date.now() - recording.started) / 1000));
      if (Date.now() - recording.started > MAX_VOICE_SECONDS * 1000) recording.rec.stop();
    }, 500);
    return () => clearInterval(t);
  }, [recording]);

  async function readShots(files: File[]) {
    const images = files.filter((f) => /^image\//.test(f.type)).slice(0, 8);
    if (!images.length) return setError("Choose a screenshot (PNG or JPG).");
    setError("");
    const parts: string[] = [];
    let chat = false;
    try {
      for (const [i, f] of images.entries()) {
        setBusy(images.length > 1 ? `Reading screenshot ${i + 1} of ${images.length}…` : "Reading the screenshot…");
        const blob = await shrink(f);
        const { blocks } = (await send("/api/read/image", blob, blob.type === "image/png" ? "shot.png" : "shot.jpg", ownKey)) as { blocks: Block[] };
        const r = shotText(blocks);
        chat ||= r.chat;
        if (r.text) parts.push(r.text);
      }
      const text = joinShots(parts);
      if (!text) return setError("No text found in that screenshot.");
      const n = images.length > 1 ? `${images.length} screenshots` : "the screenshot";
      onText(
        text,
        "screenshot",
        chat
          ? `Read from ${n}. Messages on the left are marked Client and on the right Me; check the words and who said what, then review.`
          : `Read from ${n}. Check the words, then review.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that screenshot.");
    } finally {
      setBusy("");
    }
  }

  const pastedN = pasted?.n;
  useEffect(() => {
    if (!pasted?.files.length) return;
    const t = setTimeout(() => void readShots(pasted.files), 0);
    return () => clearTimeout(t);
    // Only when a new paste arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastedN]);

  async function readVoice(file: Blob, name: string) {
    setError("");
    try {
      setBusy("Preparing the voice note…");
      const list = await pieces(file);
      const texts: string[] = [];
      if (list) {
        for (const [i, p] of list.entries()) {
          setBusy(list.length > 1 ? `Writing down the voice note… ${i + 1} of ${list.length}` : "Writing down the voice note…");
          texts.push(((await send("/api/read/voice", p, "voice.wav", ownKey)) as { text: string }).text);
        }
      } else {
        // This browser can't open the file; Sarvam may still, if it is short.
        if (file.size > 3_000_000) throw new Error("This browser can't open that audio file. Try Chrome, or a shorter note.");
        setBusy("Writing down the voice note…");
        texts.push(((await send("/api/read/voice", file, name, ownKey)) as { text: string }).text);
      }
      const text = texts.filter(Boolean).join(" ").trim();
      if (!text) return setError("No words found in that voice note.");
      onText(text, "voice", "Written down from a voice note. Check the words, then review.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't write down that voice note.");
    } finally {
      setBusy("");
    }
  }

  async function record() {
    if (recording) return recording.rec.stop();
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(null);
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (blob.size) readVoice(blob, rec.mimeType.includes("mp4") ? "note.m4a" : "note.webm");
      };
      rec.start();
      setSecs(0);
      setRecording({ rec, started: Date.now() });
    } catch {
      setError("The microphone isn't available. Allow it in the browser, or upload a voice note.");
    }
  }

  const btn = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-ink/80 hover:bg-mist disabled:opacity-50";
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className={btn} disabled={disabled || Boolean(busy) || Boolean(recording)} onClick={() => shots.current?.click()}>
          <Icon d="M4 5h16v14H4zM8 13l3 3 5-6" /> {compact ? "Screenshot" : "Add screenshots"}
        </button>
        <button type="button" className={btn} disabled={disabled || Boolean(busy) || Boolean(recording)} onClick={() => voice.current?.click()}>
          <Icon d="M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm10-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z" /> Voice note
        </button>
        {typeof window !== "undefined" && "MediaRecorder" in window && (
          <button type="button" className={`${btn} ${recording ? "bg-red-50 text-red-800" : ""}`} disabled={disabled || Boolean(busy)} onClick={record} aria-pressed={Boolean(recording)}>
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${recording ? "animate-pulse bg-red-600" : "bg-red-500/80"}`} />
            {recording ? `Stop recording ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : "Record"}
          </button>
        )}
        <input
          ref={shots}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          hidden
          aria-label="Screenshots of the client's messages"
          onChange={(e) => {
            const f = [...(e.target.files ?? [])];
            e.target.value = "";
            if (f.length) readShots(f);
          }}
        />
        <input
          ref={voice}
          type="file"
          accept="audio/*,.opus,.ogg,.m4a,.aac,.amr,.mp3,.wav,.webm"
          hidden
          aria-label="The client's voice note"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) readVoice(f, f.name || "voice.ogg");
          }}
        />
      </div>
      <p aria-live="polite" className="px-2.5 text-xs text-muted">
        {busy}
      </p>
      {error && (
        <p role="alert" className="px-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** Reads an image pasted into a text box (a copied screenshot). */
export function pastedImages(e: React.ClipboardEvent): File[] {
  return [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
}
