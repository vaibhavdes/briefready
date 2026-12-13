"use client";

import { useState } from "react";
import { encodeAnswerLink } from "@/lib/answerLink";
import { questionsMessage } from "@/lib/brief";
import type { Lang, ThreadQuestion } from "@/lib/engine/types";
import type { Group } from "@/lib/types";
import { useCopy } from "./useCopy";

export type QuestionEdits = { text: Record<string, string>; on: Record<string, boolean> };
export const NO_QE: QuestionEdits = { text: {}, on: {} };
export const MAX_QUESTIONS = 7;

const WHY: Record<Group, string> = {
  start: "Needed before work starts",
  price: "Changes the price",
  timeline: "Changes the timeline",
  later: "Good to settle early",
};

const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "hinglish", label: "Hinglish" },
  { id: "hi", label: "हिन्दी" },
];

// Edits are keyed by the question's wording so they survive a re-review.
const key = (q: ThreadQuestion) => `${q.slot}|${q.text}`;

export function selected(questions: ThreadQuestion[], qe: QuestionEdits) {
  return questions.map((q, i) => ({ ...q, text: qe.text[key(q)] ?? q.text, included: qe.on[key(q)] ?? i < MAX_QUESTIONS, k: key(q) }));
}

export default function Questions({
  questions,
  qe,
  setQe,
  lang,
  detected,
  setLang,
  title,
}: {
  questions: ThreadQuestion[];
  qe: QuestionEdits;
  setQe: (q: QuestionEdits) => void;
  lang: Lang;
  detected: Lang;
  setLang: (l: Lang) => void;
  title: string;
}) {
  const { copied, copy } = useCopy();
  const [format, setFormat] = useState<"chat" | "email">("chat");
  const [withLink, setWithLink] = useState(true);
  const list = selected(questions, qe);
  const chosen = list.filter((q) => q.included);
  const link = withLink && chosen.length && typeof window !== "undefined" ? encodeAnswerLink(window.location.origin, title, lang, chosen) : undefined;
  const message = questionsMessage(chosen, lang, format, link);

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl bg-white px-5 py-6">
        <h3 className="text-lg font-semibold">Nothing left to ask</h3>
        <p className="mt-1 text-muted">Every decision on the list is settled. Check the brief, then send it to the client to sign off.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Ranked by what each answer unblocks. Untick any, or click one to reword it.</p>
          <div role="radiogroup" aria-label="Language of the questions" className="flex rounded-md bg-white p-0.5 text-sm">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={lang === l.id}
                onClick={() => setLang(l.id)}
                className={`rounded px-2.5 py-1 ${lang === l.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
              >
                {l.label}
                {l.id === detected && <span className="sr-only"> (the client wrote in this)</span>}
                {l.id === detected && <span aria-hidden> ·</span>}
              </button>
            ))}
          </div>
        </div>
        {detected !== "en" && lang === detected && (
          <p className="-mt-2 mb-3 text-xs text-muted">The client wrote in {LANGS.find((l) => l.id === detected)?.label}, so the questions are in it too.</p>
        )}
        <ol className="space-y-2">
          {list.map((q, n) => (
            <li key={q.id} className={`flex gap-3 rounded-md bg-white px-3 py-2.5 ${q.included ? "" : "opacity-50"}`}>
              <input
                type="checkbox"
                aria-label={`Include question ${n + 1}`}
                checked={q.included}
                onChange={(e) => setQe({ ...qe, on: { ...qe.on, [q.k]: e.target.checked } })}
                className="mt-1.5 h-4 w-4 shrink-0 accent-teal"
              />
              <div className="min-w-0 flex-1">
                <textarea
                  aria-label={`Question ${n + 1}`}
                  rows={1}
                  value={q.text}
                  maxLength={300}
                  onChange={(e) => setQe({ ...qe, text: { ...qe.text, [q.k]: e.target.value } })}
                  className="field-sizing-content w-full resize-none rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-line focus:border-teal focus:outline-none"
                />
                <p className="px-1 text-xs text-muted">
                  {WHY[q.group]}
                  {q.options.length > 0 && <span className="block">Offers: {q.options.join(" / ")}</span>}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="xl:sticky xl:top-6 xl:self-start">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-semibold">What the client will get</p>
          <div role="radiogroup" aria-label="Message format" className="flex rounded-md bg-white p-0.5 text-sm">
            {(["chat", "email"] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={format === f}
                onClick={() => setFormat(f)}
                className={`rounded px-3 py-1 ${format === f ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
              >
                {f === "chat" ? "Chat message" : "Email"}
              </button>
            ))}
          </div>
        </div>
        <label className="mb-2 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={withLink} onChange={(e) => setWithLink(e.target.checked)} className="mt-1 h-4 w-4 accent-teal" />
          <span>
            Add an answer link
            <span className="block text-xs text-muted">The client taps answers on their phone and sends them back. Nothing is stored; the questions travel inside the link.</span>
          </span>
        </label>
        <div className="ml-auto max-w-[34rem] rounded-2xl rounded-tr-sm bg-teal-soft px-4 py-3 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words">
          {chosen.length ? message : "Tick at least one question to build the message."}
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={chosen.length === 0}
            onClick={() => copy(format, message)}
            className="flex-1 rounded-md bg-teal px-4 py-2.5 font-medium text-white hover:bg-teal-dark disabled:opacity-50"
          >
            {copied === format ? "Copied. Paste it into your chat." : format === "chat" ? "Copy chat message" : "Copy email"}
          </button>
          {link && (
            <a href={link} target="_blank" rel="noreferrer" className="rounded-md border border-line bg-white px-3 py-2.5 text-sm hover:border-ink">
              Preview link
            </a>
          )}
        </div>
        <p className="mt-3 text-sm text-muted">When the client answers, paste their reply under the conversation on the left. The brief updates and only the open questions stay here.</p>
      </div>
    </div>
  );
}
