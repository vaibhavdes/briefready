"use client";

import { useEffect, useState } from "react";
import { NO_EDITS, type Edits } from "@/lib/brief";
import { PROJECT_TYPES } from "@/lib/checklists";
import { EXAMPLES } from "@/lib/examples";
import { DEFAULT_SETTINGS, PROVIDERS, type AiSettings } from "@/lib/providers";
import { buildQuestions, slotStates } from "@/lib/review";
import type { Analysis, Item, ProjectType, SlotId } from "@/lib/types";
import Brief from "./Brief";
import Message from "./Message";
import Questions, { selected, type QuestionEdits } from "./Questions";
import DecisionBoard from "./Readiness";
import Review from "./Review";
import Settings from "./Settings";

type Step = "review" | "brief" | "questions";
type Saved = { input: string; analysis: Analysis | null; edits: Edits; qe: QuestionEdits };

const NO_QE: QuestionEdits = { text: {}, on: {} };
const SESSION_KEY = "briefready:last";
const SETTINGS_KEY = "briefready:ai";

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export default function BriefReady() {
  const [saved] = useState(() => load<Saved>(SESSION_KEY, { input: "", analysis: null, edits: NO_EDITS, qe: NO_QE }));
  const [input, setInput] = useState(saved.input);
  const [chosenType, setChosenType] = useState<ProjectType | "auto">("auto");
  const [analysis, setAnalysis] = useState<Analysis | null>(saved.analysis);
  const [edits, setEdits] = useState<Edits>(saved.edits);
  const [qe, setQe] = useState<QuestionEdits>(saved.qe);
  const [step, setStep] = useState<Step>("review");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [slotFilter, setSlotFilter] = useState<SlotId | null>(null);
  const [runId, setRunId] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState<AiSettings>(() => load(SETTINGS_KEY, DEFAULT_SETTINGS));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sharedKey, setSharedKey] = useState(false);

  useEffect(() => {
    fetch("/api/analyze")
      .then((r) => r.json())
      .then((d) => setSharedKey(Boolean(d.sharedKey)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ input, analysis, edits, qe } satisfies Saved));
  }, [input, analysis, edits, qe]);

  function saveSettings(s: AiSettings) {
    setSettings(s);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }

  async function run(text = input) {
    if (text.trim().length < 3) {
      setError("Paste the client's message first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, projectType: chosenType === "auto" ? null : chosenType, ai: settings }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The review didn't finish. Try again.");
      setAnalysis(data);
      setEdits(NO_EDITS);
      setQe(NO_QE);
      setStep("review");
      setActiveId(null);
      setSlotFilter(null);
      setRunId(String(Date.now()));
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(
        e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Couldn't reach the BriefReady server. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  // Board edits and project-type changes are re-checked here, without another AI call.
  function update(items: Item[], projectType = analysis!.projectType) {
    const slots = slotStates(projectType, items);
    setAnalysis({ ...analysis!, items, projectType, slots, questions: buildQuestions(projectType, items, slots, analysis!.aiQuestions ?? []) });
    setQe(NO_QE);
  }

  function pickSlot(s: SlotId | null) {
    setSlotFilter(s);
    setActiveId(null);
    setStep("review");
  }

  const usingAi = Boolean(settings.apiKey) || (settings.provider === "groq" && sharedKey);
  const aiLabel = usingAi ? `${PROVIDERS[settings.provider].label}, ${settings.model}` : "Rules only";

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-5 pt-5">
        <button type="button" onClick={() => setAnalysis(null)} className="flex items-center gap-2 rounded-md" aria-label="BriefReady home">
          <Logo />
          <span className="text-lg font-semibold tracking-tight">BriefReady</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="Choose the AI provider, model and key"
          className="flex min-w-0 items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm hover:ring-1 hover:ring-line"
        >
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${usingAi ? "bg-teal" : "bg-amber"}`} />
          <span className="text-muted">AI</span>
          <span className="max-w-[13rem] truncate font-medium">{aiLabel}</span>
        </button>
      </header>

      {!analysis ? (
        <main className="mx-auto grid max-w-[1240px] gap-12 px-5 pb-20 pt-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:pt-20">
          <section>
            <h1 className="max-w-[16ch] text-[2.4rem] font-semibold leading-[1.06] tracking-[-0.025em] sm:text-[3.2rem]">
              Find out what the client actually asked for.
            </h1>
            <p className="mt-4 max-w-[54ch] text-[17px] text-muted">
              Paste their message. Every point gets sorted into settled, unclear or missing, with their own words as proof. Then you get a brief to edit and the questions to send back.
            </p>

            <form
              className="mt-8"
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
            >
              <div className="rounded-2xl bg-white p-2 focus-within:ring-2 focus-within:ring-teal">
                <label htmlFor="request" className="sr-only">
                  The client&apos;s message
                </label>
                <textarea
                  id="request"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && run()}
                  rows={6}
                  maxLength={6000}
                  placeholder="Paste the WhatsApp message, email or call notes here"
                  className="w-full resize-y rounded-xl bg-transparent px-3 py-2.5 font-serif text-[19px] leading-relaxed placeholder:text-muted/70 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mist px-2 pt-2">
                  <label className="flex items-center gap-2 text-sm text-muted">
                    Project
                    <select
                      value={chosenType}
                      onChange={(e) => setChosenType(e.target.value as ProjectType | "auto")}
                      className="rounded-md border border-line bg-white px-2 py-1 text-ink"
                    >
                      <option value="auto">Work it out from the message</option>
                      {PROJECT_TYPES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit" disabled={busy} className="rounded-xl bg-teal px-5 py-2.5 font-medium text-white hover:bg-teal-dark disabled:opacity-60">
                    {busy ? "Reviewing…" : "Review message"}
                  </button>
                </div>
              </div>
              {error && (
                <p role="alert" className="mt-3 text-sm text-red-700">
                  {error}
                </p>
              )}
            </form>

            <p className="mt-6 max-w-[62ch] text-sm text-muted">
              Nothing is stored on a server; your last review stays in this browser. Phone numbers and emails are hidden before the message goes to the AI. With no AI set up, a
              rules-only review still runs.
            </p>
          </section>

          <aside>
            <h2 className="font-semibold">No message to hand? Try one of these</h2>
            <p className="text-sm text-muted">The kind of requests freelancers get every week, from one line to a long email.</p>
            <ul className="mt-4 space-y-2.5">
              {EXAMPLES.map((ex) => (
                <li key={ex.label}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setInput(ex.text);
                      run(ex.text);
                    }}
                    className="w-full rounded-2xl rounded-tl-[4px] bg-white px-4 py-3 text-left hover:ring-2 hover:ring-teal disabled:opacity-60"
                  >
                    <span className="block text-sm font-semibold">{ex.label}</span>
                    <span className="mt-0.5 line-clamp-2 font-serif text-[16px] leading-snug text-ink/85">{ex.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </main>
      ) : (
        <main className="mx-auto max-w-[1240px] px-5 pb-20 pt-8 lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-10">
          <aside className="space-y-7 lg:sticky lg:top-6 lg:self-start">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className="font-semibold">The client&apos;s message</h2>
                <button type="button" onClick={() => setAnalysis(null)} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
                  Review another
                </button>
              </div>
              <div className="max-h-[38vh] overflow-auto rounded-2xl rounded-tl-[4px] bg-white px-4 py-3">
                <Message
                  text={analysis.text}
                  items={analysis.items}
                  vague={analysis.vague}
                  activeId={activeId}
                  onPick={(id) => {
                    setActiveId(id);
                    setSlotFilter(null);
                    setStep("review");
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                Click a highlight to see why it was marked.
                {analysis.masked > 0 && ` ${analysis.masked} contact detail${analysis.masked > 1 ? "s were" : " was"} hidden.`}
              </p>
            </div>

            <DecisionBoard type={analysis.projectType} slots={analysis.slots} selected={slotFilter} onSelect={pickSlot} runId={runId} />

            <div className="space-y-2 text-sm">
              <label className="flex flex-wrap items-center gap-2 text-muted">
                Checked against the list for a
                <select
                  value={analysis.projectType}
                  onChange={(e) => update(analysis.items, e.target.value as ProjectType)}
                  className="rounded-md border border-line bg-white px-1.5 py-0.5 text-ink"
                >
                  {PROJECT_TYPES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label.toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-muted">
                {analysis.mode === "ai"
                  ? `Read by ${analysis.model}. Every quote was then checked word for word against the message.`
                  : "Rules-only review: word lists and checklists, no AI."}
              </p>
              {analysis.notice && (
                <div role="status" className="rounded-lg bg-amber-soft px-3 py-2 text-amber-ink">
                  {analysis.notice}{" "}
                  <button type="button" onClick={() => setSettingsOpen(true)} className="font-medium underline underline-offset-2">
                    Open AI settings
                  </button>
                </div>
              )}
            </div>
          </aside>

          <section className="mt-10 lg:mt-0">
            <nav aria-label="Steps" className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1">
              {(
                [
                  ["review", "Review", `${analysis.items.length} points`],
                  ["brief", "Brief", "edit and copy"],
                  ["questions", "Questions", `${selected(analysis.questions, qe).filter((q) => q.included).length} to send`],
                ] as const
              ).map(([id, label, sub], n) => (
                <button
                  key={id}
                  type="button"
                  aria-current={step === id ? "step" : undefined}
                  onClick={() => setStep(id)}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left sm:px-3 ${step === id ? "bg-ink text-white" : "hover:bg-mist"}`}
                >
                  <span
                    aria-hidden
                    className={`hidden h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold sm:grid ${step === id ? "bg-white text-ink" : "bg-mist text-muted"}`}
                  >
                    {n + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-tight">{label}</span>
                    <span className={`block truncate text-xs ${step === id ? "text-white/70" : "text-muted"}`}>{sub}</span>
                  </span>
                </button>
              ))}
            </nav>

            <div className="pt-7">
              {step === "review" && (
                <>
                  <Review
                    analysis={analysis}
                    activeId={activeId}
                    slotFilter={slotFilter}
                    onClearFilter={() => setSlotFilter(null)}
                    onPick={setActiveId}
                    onStatus={(id, status) => update(analysis.items.map((i) => (i.id === id ? { ...i, status } : i)))}
                    onRemove={(id) => update(analysis.items.filter((i) => i.id !== id))}
                  />
                  <Next onClick={() => setStep("brief")} label="Next: the brief" note="Built only from the confirmed points." />
                </>
              )}
              {step === "brief" && (
                <>
                  <Brief analysis={analysis} edits={edits} setEdits={setEdits} />
                  <Next onClick={() => setStep("questions")} label="Next: questions for the client" note="For everything still unclear or missing." />
                </>
              )}
              {step === "questions" && <Questions questions={analysis.questions} qe={qe} setQe={setQe} />}
            </div>
          </section>
        </main>
      )}

      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} settings={settings} onSave={saveSettings} sharedKey={sharedKey} />}
    </div>
  );
}

function Next({ onClick, label, note }: { onClick: () => void; label: string; note: string }) {
  return (
    <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-5">
      <button type="button" onClick={onClick} className="rounded-xl bg-teal px-5 py-2.5 font-medium text-white hover:bg-teal-dark">
        {label}
      </button>
      <span className="text-sm text-muted">{note}</span>
    </div>
  );
}

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0f6b5c" />
      <rect x="7" y="8" width="18" height="4.5" rx="1.5" fill="#d4ebe3" />
      <rect x="7" y="15" width="12" height="4.5" rx="1.5" fill="#fce7ae" />
      <rect x="7.5" y="22.5" width="13" height="3.5" rx="1.5" fill="none" stroke="#d4ebe3" strokeDasharray="2 1.5" />
    </svg>
  );
}
