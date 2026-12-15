"use client";

import { StatusMark } from "./Icon";

// What a review of this message really gives (checked by a test), shown before anyone pastes anything.
export const PREVIEW_TEXT =
  "Hi, need a website for my yoga studio, something modern. Class schedule aur online booking chahiye, Holi se pehle. Budget 20k tak. Blog nahi chahiye.";

type Part = string | [string, "ok" | "unc" | "out"];
const PARTS: Part[] = [
  "Hi, need a ",
  ["website", "ok"],
  " for my yoga studio, something ",
  ["modern", "unc"],
  ". ",
  ["Class schedule", "ok"],
  " aur ",
  ["online booking", "ok"],
  " chahiye, ",
  ["Holi se pehle", "ok"],
  ". ",
  ["Budget 20k tak", "ok"],
  ". ",
  ["Blog nahi chahiye", "out"],
  ".",
];

const ROWS = [
  { state: "confirmed" as const, head: "Confirmed", line: "Website, class schedule, online booking, before Holi, up to 20k" },
  { state: "unclear" as const, head: "Unclear", line: "“Modern” means something different to everyone. Ask for sites they like." },
  { state: "missing" as const, head: "Missing", line: "Goal, number of pages, who writes the text, revisions and 3 more" },
  { state: "excluded" as const, head: "Not wanted", line: "Blog. It goes under “Not included” in the brief." },
];

export default function HomePreview({ onTry, busy }: { onTry: (text: string) => void; busy: boolean }) {
  return (
    <section aria-labelledby="h-preview" className="lg:col-span-2">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="h-preview" className="font-semibold">
          <span className="mr-2 rounded bg-ink px-1.5 py-0.5 align-[2px] text-xs font-medium text-white">Example</span>
          What you get back
        </h2>
        <button type="button" disabled={busy} onClick={() => onTry(PREVIEW_TEXT)} className="text-sm font-medium text-teal-dark underline underline-offset-2 hover:text-ink disabled:opacity-60">
          Try this example
        </button>
      </div>
      <div className="mt-4 grid overflow-hidden rounded-2xl bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col border-b border-line p-5 lg:border-b-0 lg:border-r">
          <p className="text-sm text-muted">The client&apos;s message</p>
          <p className="mt-2 font-serif text-[18px] leading-relaxed [&_mark]:cursor-default">
            {PARTS.map((p, i) => (typeof p === "string" ? p : <mark key={i} className={`mark-${p[1]}`}>{p[0]}</mark>))}
          </p>
          <div className="mt-5 lg:mt-auto lg:pt-5">
            <p className="text-sm text-muted">
              <span className="font-semibold text-ink">4 of 12</span> decisions settled
            </p>
            <div aria-hidden className="mt-2 grid grid-cols-12 gap-[3px]">
              {[...Array(12)].map((_, i) => (
                <span key={i} className={`h-3 rounded-[3px] ${i < 4 ? "state-settled" : i === 4 ? "state-unclear" : "state-missing"}`} />
              ))}
            </div>
          </div>
        </div>
        <div className="p-5">
          <ul className="grid gap-3.5">
            {ROWS.map((r) => (
              <li key={r.head} className="grid grid-cols-[1.25rem_1fr] items-start gap-x-3">
                <span className="mt-0.5">
                  <StatusMark state={r.state} />
                </span>
                <p>
                  <span className="font-semibold">{r.head}.</span> <span className="text-ink/80">{r.line}</span>
                </p>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-sm text-muted">First question to send</p>
            <p className="mt-2 max-w-[34rem] rounded-2xl rounded-tr-sm bg-teal-soft px-4 py-2.5">What&apos;s the main thing this should achieve for you?</p>
            <ul className="mt-2 flex flex-wrap gap-1.5 text-sm" aria-label="Answer options">
              {["More enquiries or leads", "Selling online", "Showing your work", "Something else"].map((o) => (
                <li key={o} className="rounded-full border border-line px-2.5 py-0.5 text-ink/80">
                  {o}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
