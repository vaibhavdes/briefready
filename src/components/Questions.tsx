"use client";

import { useEffect, useState } from "react";
import { makeAnswerLink } from "@/lib/answerLink";
import { withInbox, type Inbox } from "@/lib/inbox";
import { questionsMessage } from "@/lib/brief";
import type { Lang, ThreadQuestion } from "@/lib/engine/types";
import type { Group } from "@/lib/types";
import { useCopy } from "./useCopy";
import { Icon } from "./Icon";
import { shorten } from "@/lib/shortLink";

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
  inbox,
  waiting,
}: {
  questions: ThreadQuestion[];
  qe: QuestionEdits;
  setQe: (q: QuestionEdits) => void;
  lang: Lang;
  detected: Lang;
  setLang: (l: Lang) => void;
  title: string;
  inbox?: Inbox | null;
  waiting?: boolean;
}) {
  const { copied, copy } = useCopy();
  const [format, setFormat] = useState<"chat" | "email">("chat");
  const [withLink, setWithLink] = useState(true);
  const list = selected(questions, qe);
  const chosen = list.filter((q) => q.included);
  const [made, setMade] = useState<{ key: string; link: string } | null>(null);
  const linkKey = JSON.stringify([title, lang, chosen.map((q) => [q.text, q.options])]);
  useEffect(() => {
    let live = true;
    const qs = JSON.parse(linkKey)[2].map(([text, options]: [string, string[]]) => ({ text, options }));
    if (!qs.length) return;
    // Short, once the ticks settle: each change would otherwise save a new link.
    const t = setTimeout(async () => {
      const link = await shorten(withInbox(await makeAnswerLink(window.location.origin, title, lang, qs), inbox));
      if (live) setMade({ key: linkKey, link });
    }, 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [linkKey, title, lang, inbox]);
  const link = withLink && chosen.length && made?.key === linkKey && !waiting ? made.link : undefined;
  const message = questionsMessage(chosen, lang, format, link);
  // A long link (when short links aren't available) is cut in the preview; the copied message has all of it.
  const shown = link && link.length > 120 ? message.replace(link, `${link.slice(0, link.indexOf("#") + 9)}…`) : message;
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`;

  const actions = (
    <>
      <button
        type="button"
        disabled={chosen.length === 0}
        onClick={() => copy(format, message)}
        className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-teal px-4 py-2.5 font-medium text-white hover:bg-teal-dark disabled:opacity-50"
      >
        <Icon name={copied === format ? "check" : "copy"} />
        {copied === format ? "Copied. Paste it into your chat." : format === "chat" ? "Copy chat message" : "Copy email"}
      </button>
      {format === "chat" && chosen.length > 0 && (
        <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-line bg-white px-3 py-2.5 text-sm hover:border-ink">
          <Icon name="chat" />
          Send on WhatsApp
        </a>
      )}
    </>
  );

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl bg-white px-5 py-6">
        <h3 className="text-lg font-semibold">Nothing left to ask</h3>
        <p className="mt-1 text-muted">Everything is settled. Send the brief to the client to agree.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Most important first. Untick any, or click one to reword it.</p>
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
        {chosen.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-white p-2 xl:hidden">
            <p className="w-full px-1 text-sm text-muted">
              {chosen.length} question{chosen.length > 1 ? "s" : ""} ready. The full message is below.
            </p>
            {actions}
          </div>
        )}
        {detected !== "en" && lang === detected && (
          <p className="-mt-2 mb-3 text-xs text-muted">The client wrote in {LANGS.find((l) => l.id === detected)?.label}, so the questions are in it too.</p>
        )}
        <ol className="space-y-2">
          {list.map((q, n) => (
            <li key={q.id} className={`flex gap-3 rounded-md px-3 py-2.5 ${q.included ? "bg-white" : "border border-dashed border-line text-muted"}`}>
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
                <p className="px-1 text-xs text-muted">{WHY[q.group]}</p>
                {q.options.length > 0 && (
                  <ul aria-label="Suggested answers" className="mt-1.5 flex flex-wrap gap-1.5 px-1">
                    {q.options.map((o) => (
                      <li key={o} className="rounded-full bg-mist px-2 py-0.5 text-xs">
                        {o}
                      </li>
                    ))}
                  </ul>
                )}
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
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1 ${format === f ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
              >
                <Icon name={f === "chat" ? "chat" : "mail"} size={14} />
                {f === "chat" ? "Chat message" : "Email"}
              </button>
            ))}
          </div>
        </div>
        <label className="mb-2 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={withLink} onChange={(e) => setWithLink(e.target.checked)} className="mt-1 h-4 w-4 accent-teal" />
          <span>
            Add an answer link
            <span className="block text-xs text-muted">The client taps their answers and sends them back to you.</span>
          </span>
        </label>
        <div className="ml-auto max-w-[34rem] rounded-2xl rounded-tr-sm bg-teal-soft px-4 py-3 text-[14.5px] leading-relaxed whitespace-pre-wrap break-words">
          {chosen.length ? shown : "Tick at least one question to build the message."}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {actions}
          {link && (
            <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-line bg-white px-3 py-2.5 text-sm hover:border-ink">
              <Icon name="eye" />
              Preview link
            </a>
          )}
        </div>
        <p className="mt-3 text-sm text-muted">
          {link && inbox
            ? "Answers sent from the link appear at the top of this page, ready to add. A reply in the chat can still be pasted under the conversation."
            : "When the client answers, paste their reply under the conversation. The brief updates."}
        </p>
      </div>
    </div>
  );
}
