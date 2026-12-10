"use client";

import { useState } from "react";
import { questionsForEmail, questionsForWhatsApp } from "@/lib/brief";
import { MAX_QUESTIONS } from "@/lib/review";
import type { Group, Question } from "@/lib/types";
import { useCopy } from "./useCopy";

export type QuestionEdits = { text: Record<string, string>; on: Record<string, boolean> };

const WHY: Record<Group, string> = {
  start: "Needed before work starts",
  price: "Changes the price",
  timeline: "Changes the timeline",
  later: "Good to settle early",
};

export function selected(questions: Question[], qe: QuestionEdits) {
  return questions.map((q, i) => ({ ...q, text: qe.text[q.id] ?? q.text, included: qe.on[q.id] ?? i < MAX_QUESTIONS }));
}

export default function Questions({ questions, qe, setQe }: { questions: Question[]; qe: QuestionEdits; setQe: (q: QuestionEdits) => void }) {
  const { copied, copy } = useCopy();
  const [format, setFormat] = useState<"whatsapp" | "email">("whatsapp");
  const list = selected(questions, qe);
  const chosen = list.filter((q) => q.included);
  const message = format === "whatsapp" ? questionsForWhatsApp(chosen) : questionsForEmail(chosen);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div>
        <p className="mb-4 text-sm text-muted">
          Ranked by what each answer unblocks. The top {Math.min(MAX_QUESTIONS, list.length)} are ticked. Untick any, or click a question to reword it.
        </p>
        <ol className="space-y-2">
          {list.map((q, n) => (
            <li key={q.id} className={`flex gap-3 rounded-md bg-white px-3 py-2.5 ${q.included ? "" : "opacity-50"}`}>
              <input
                type="checkbox"
                aria-label={`Include question ${n + 1}`}
                checked={q.included}
                onChange={(e) => setQe({ ...qe, on: { ...qe.on, [q.id]: e.target.checked } })}
                className="mt-1.5 h-4 w-4 shrink-0 accent-teal"
              />
              <div className="min-w-0 flex-1">
                <textarea
                  aria-label={`Question ${n + 1}`}
                  rows={1}
                  value={q.text}
                  onChange={(e) => setQe({ ...qe, text: { ...qe.text, [q.id]: e.target.value } })}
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
            {(["whatsapp", "email"] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={format === f}
                onClick={() => setFormat(f)}
                className={`rounded px-3 py-1 ${format === f ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
              >
                {f === "whatsapp" ? "Chat message" : "Email"}
              </button>
            ))}
          </div>
        </div>
        <div className="ml-auto max-w-[34rem] rounded-2xl rounded-tr-sm bg-teal-soft px-4 py-3 text-[14.5px] leading-relaxed whitespace-pre-wrap">
          {chosen.length ? message : "Tick at least one question to build the message."}
        </div>
        <button
          type="button"
          disabled={chosen.length === 0}
          onClick={() => copy(format, message)}
          className="mt-4 w-full rounded-md bg-teal px-4 py-2.5 font-medium text-white hover:bg-teal-dark disabled:opacity-50"
        >
          {copied === format ? "Copied. Paste it into your chat." : format === "whatsapp" ? "Copy chat message" : "Copy email"}
        </button>
      </div>
    </div>
  );
}
