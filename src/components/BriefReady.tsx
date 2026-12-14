"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildBrief, NO_EDITS, type Edits } from "@/lib/brief";
import { briefCode, briefPayload, readAgreement } from "@/lib/briefLink";
import { PROJECT_TYPES } from "@/lib/checklists";
import { changes as diff, finalise, pointKey, type Overrides } from "@/lib/engine/finalise";
import type { RunResult } from "@/lib/engine/run";
import { reviewThread } from "@/lib/engine/review";
import type { Lang } from "@/lib/engine/types";
import { EXAMPLES } from "@/lib/examples";
import { DEFAULT_SETTINGS, PROVIDERS, type AiSettings } from "@/lib/providers";
import type { ProjectType, SlotId } from "@/lib/types";
import Brief from "./Brief";
import Conversation from "./Conversation";
import Questions, { NO_QE, selected, type QuestionEdits } from "./Questions";
import DecisionBoard from "./Readiness";
import Review from "./Review";
import Settings from "./Settings";

type Step = "review" | "brief" | "questions";
type Msg = { role: "request" | "reply"; text: string };
type Change = ReturnType<typeof diff>;
type Snapshot = { messages: Msg[]; result: RunResult; version: number; change: Change | null; sentType: ProjectType | null };
type Saved = {
  v: 3;
  messages: Msg[];
  result: RunResult | null;
  overrides: Overrides;
  dismissed: string[];
  edits: Edits;
  qe: QuestionEdits;
  lang: Lang | null;
  projectType: ProjectType | null;
  version: number;
  change: Change | null;
  history: Snapshot[];
  /** The project type sent with the last review, so a reload reproduces it. */
  sentType: ProjectType | null;
  /** The client's agreement to one exact version of the brief. */
  agreed: { version: number; code: string } | null;
};

const EMPTY: Saved = { v: 3, messages: [], result: null, overrides: {}, dismissed: [], edits: NO_EDITS, qe: NO_QE, lang: null, projectType: null, version: 1, change: null, history: [], sentType: null, agreed: null };
const SESSION_KEY = "briefready:v3";
const SETTINGS_KEY = "briefready:ai";
// What is being typed, so a refresh in the middle of a review loses nothing.
const DRAFT_KEY = "briefready:draft";
type Draft = { input: string; reply: string };
const MAX_TEXT = 6000;

function load<T extends object>(key: string, fallback: T, check?: (x: T) => boolean): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const v = { ...fallback, ...JSON.parse(raw) };
    return !check || check(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

async function post(body: object, signal: AbortSignal): Promise<RunResult> {
  const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.review) throw new Error(data.error ?? "The review didn't finish. Try again.");
  return data;
}

export default function BriefReady() {
  // This component only runs in the browser (see ClientApp), so saved state can load on first render.
  // A saved review is worked out again with this version of the engine, from the
  // saved messages and AI points, so an old save never shows old mistakes.
  const [s, setS] = useState<Saved>(() => {
    const x = load<Saved>(SESSION_KEY, EMPTY, (v) => v.v === 3 && Array.isArray(v.messages) && (!v.result || Array.isArray(v.result.review?.points)));
    if (!x.result || !x.messages.length) return x;
    try {
      const review = reviewThread({ messages: x.messages, projectType: x.sentType ?? null, ai: x.result.drafts ?? {} });
      return { ...x, result: { ...x.result, review } };
    } catch {
      return EMPTY;
    }
  });
  const [open, setOpen] = useState(false); // false = home page
  const [hasSaved, setHasSaved] = useState(() => Boolean(s.result));
  const [draft, setDraft] = useState<Draft>(() => load<Draft>(DRAFT_KEY, { input: "", reply: "" }, (d) => typeof d.input === "string" && typeof d.reply === "string"));
  const input = draft.input;
  const reply = draft.reply;
  const keep = (d: Draft) => {
    setDraft(d);
    try {
      if (d.input || d.reply) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
      else localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Storage full or blocked: typing still works, it just isn't kept.
    }
  };
  const setInput = (v: string) => keep({ ...draft, input: v });
  const setReply = (v: string) => keep({ ...draft, reply: v });
  const [chosenType, setChosenType] = useState<ProjectType | "auto">("auto");
  const [step, setStep] = useState<Step>("review");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [slotFilter, setSlotFilter] = useState<SlotId | null>(null);
  const [busy, setBusy] = useState<"" | "review" | "reply">("");
  const [error, setError] = useState("");
  const [settings, setSettings] = useState<AiSettings>(() => load(SETTINGS_KEY, DEFAULT_SETTINGS, (x) => x.provider in PROVIDERS));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sharedKey, setSharedKey] = useState(false);
  const abort = useRef<AbortController | null>(null);
  // Guards against a double click: state updates only after the next render, a ref at once.
  const inFlight = useRef(false);
  // After a review, keyboard and screen-reader users land on the results, not the page top.
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const focusResults = () => requestAnimationFrame(() => resultsHeading.current?.focus());

  useEffect(() => {
    fetch("/api/analyze")
      .then((r) => r.json())
      .then((d) => setSharedKey(Boolean(d.sharedKey)))
      .catch(() => {});
  }, []);

  function save(next: Saved) {
    setS(next);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      setHasSaved(Boolean(next.result));
    } catch {
      // Storage full or blocked: the review still works, it just won't survive a refresh.
    }
  }

  const final = useMemo(
    () => (s.result ? finalise(s.result.review, s.overrides, { projectType: s.projectType ?? undefined, lang: s.lang ?? undefined, dismissed: s.dismissed }) : null),
    [s.result, s.overrides, s.projectType, s.lang, s.dismissed],
  );

  function failMessage(e: unknown) {
    if (e instanceof DOMException && e.name === "AbortError") return "The review took too long and was stopped. Try again; with no answer from the AI it falls back to rules in a few seconds.";
    if (e instanceof Error && e.message !== "Failed to fetch" && !/NetworkError|Load failed/.test(e.message)) return e.message;
    return "Couldn't reach BriefReady. Check your connection and try again. Your text is still here.";
  }

  async function review(text = input) {
    if (inFlight.current) return;
    const t = text.trim();
    if (t.length < 3) return setError("Paste the client's message first.");
    if (t.length > MAX_TEXT) return setError(`That's ${t.length.toLocaleString()} characters. Paste up to ${MAX_TEXT.toLocaleString()}, the part about the work.`);
    inFlight.current = true;
    setBusy("review");
    setError("");
    abort.current = new AbortController();
    const timer = setTimeout(() => abort.current?.abort(), 60_000);
    try {
      const messages: Msg[] = [{ role: "request", text: t }];
      const result = await post({ messages, projectType: chosenType === "auto" ? null : chosenType, ai: settings }, abort.current.signal);
      const sentType = chosenType === "auto" ? null : chosenType;
      save({ ...EMPTY, messages, result, projectType: sentType, sentType });
      setOpen(true);
      focusResults();
      setStep("review");
      setActiveId(null);
      setSlotFilter(null);
      keep({ input: "", reply: "" });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(failMessage(e));
    } finally {
      clearTimeout(timer);
      inFlight.current = false;
      setBusy("");
    }
  }

  async function addReply() {
    if (inFlight.current || !s.result || !final) return;
    const t = reply.trim();
    if (t.length < 1) return setError("Paste the client's reply first.");
    if (t.length > MAX_TEXT) return setError(`That reply is ${t.length.toLocaleString()} characters. Paste up to ${MAX_TEXT.toLocaleString()}.`);
    if (s.messages.some((m) => m.text.trim() === t)) return setError("That reply is already in the conversation.");
    // The client agreeing to the shared brief is a sign-off, not a reply to review.
    const agreement = readAgreement(t);
    if (agreement) {
      const current = await briefCode(briefPayload(buildBrief(final, s.edits), s.version));
      if (agreement.code !== current) {
        return setError(
          agreement.version === s.version
            ? `The client agreed to an earlier copy of version ${s.version} (code ${agreement.code}). You've changed the brief since; send them the new link.`
            : `The client agreed to version ${agreement.version} (code ${agreement.code}). The brief is now version ${s.version}; send them the new link.`,
        );
      }
      save({ ...s, agreed: agreement });
      setReply("");
      setError("");
      setStep("brief");
      return;
    }
    if (s.messages.length >= 12) return setError("This conversation has 12 messages, the most one review holds. Start a new review with the latest details.");
    inFlight.current = true;
    setBusy("reply");
    setError("");
    abort.current = new AbortController();
    const timer = setTimeout(() => abort.current?.abort(), 60_000);
    try {
      const messages: Msg[] = [...s.messages, { role: "reply", text: t }];
      const projectType = s.projectType ?? s.result.review.projectType;
      const result = await post({ messages, projectType, ai: settings, drafts: s.result.drafts }, abort.current.signal);
      const after = finalise(result.review, s.overrides, { projectType, lang: s.lang ?? undefined, dismissed: s.dismissed });
      const snapshot: Snapshot = { messages: s.messages, result: s.result, version: s.version, change: s.change, sentType: s.sentType };
      save({ ...s, messages, result, projectType, sentType: projectType, version: s.version + 1, change: diff(final, after), history: [...s.history, snapshot].slice(-5) });
      setReply("");
      setStep("review");
      setActiveId(null);
      setSlotFilter(null);
    } catch (e) {
      setError(failMessage(e));
    } finally {
      clearTimeout(timer);
      inFlight.current = false;
      setBusy("");
    }
  }

  function undoReply() {
    const prev = s.history.at(-1);
    if (!prev) return;
    save({ ...s, ...prev, history: s.history.slice(0, -1) });
  }

  function pickSlot(id: SlotId | null) {
    setSlotFilter(id);
    setActiveId(null);
    setStep("review");
  }

  function saveSettings(x: AiSettings) {
    setSettings(x);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(x));
    } catch {}
  }

  function clearSaved() {
    if (!window.confirm("Delete the saved review from this browser? This can't be undone.")) return;
    localStorage.removeItem(SESSION_KEY);
    setS(EMPTY);
    setHasSaved(false);
    setOpen(false);
  }

  const usingAi = Boolean(settings.apiKey) || (settings.provider !== "custom" && sharedKey);
  const aiLabel = usingAi ? (settings.apiKey ? PROVIDERS[settings.provider].label : "AI on") : "AI off";
  const brief = final ? buildBrief(final, s.edits) : null;
  const toSend = final ? selected(final.questions, s.qe).filter((q) => q.included).length : 0;

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-5 pt-5">
        <button type="button" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md" aria-label="BriefReady home">
          <Logo />
          <span className="text-lg font-semibold tracking-tight">BriefReady</span>
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title="AI settings"
          className="flex min-w-0 items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm hover:ring-1 hover:ring-line"
        >
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${usingAi ? "bg-teal" : "bg-amber"}`} />
          <span className="max-w-[13rem] truncate font-medium">{aiLabel}</span>
        </button>
      </header>

      {!open || !final || !s.result ? (
        <main className="mx-auto grid max-w-[1240px] gap-12 px-5 pb-20 pt-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:pt-20">
          <section>
            <h1 className="max-w-[16ch] text-[2.4rem] font-semibold leading-[1.06] tracking-[-0.025em] sm:text-[3.2rem]">Find out what the client actually asked for.</h1>
            <p className="mt-4 max-w-[54ch] text-[17px] text-muted">
              Paste a WhatsApp message, email or call notes in English, Hinglish or Hindi. See what&apos;s agreed, what&apos;s vague and what&apos;s missing, then send the right questions back.
            </p>

            <form
              className="mt-8"
              onSubmit={(e) => {
                e.preventDefault();
                review();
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
                  onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && review()}
                  rows={6}
                  aria-describedby="request-help"
                  placeholder="Paste the WhatsApp message, email or call notes here"
                  className="w-full resize-y rounded-xl bg-transparent px-3 py-2.5 font-serif text-[19px] leading-relaxed placeholder:text-muted/70 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mist px-2 pt-2">
                  <label className="flex items-center gap-2 text-sm text-muted">
                    Project
                    <select value={chosenType} onChange={(e) => setChosenType(e.target.value as ProjectType | "auto")} className="rounded-md border border-line bg-white px-2 py-1 text-ink">
                      <option value="auto">Detect from the message</option>
                      {PROJECT_TYPES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className={`text-xs ${input.length > MAX_TEXT ? "font-medium text-red-700" : "text-muted"}`} id="request-help">
                    {input.length > 0 && `${input.length.toLocaleString()} / ${MAX_TEXT.toLocaleString()}`}
                  </span>
                  <button type="submit" disabled={Boolean(busy)} className="rounded-xl bg-teal px-5 py-2.5 font-medium text-white hover:bg-teal-dark disabled:opacity-60">
                    {busy === "review" ? "Reviewing…" : "Review message"}
                  </button>
                </div>
              </div>
              {error && !open && (
                <p role="alert" className="mt-3 text-sm text-red-700">
                  {error}
                </p>
              )}
            </form>

            {hasSaved && s.result && (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white/70 px-4 py-3 text-sm">
                <span>
                  Your last review is saved in this browser
                  {s.messages.length > 1 && ` (with ${s.messages.length - 1} repl${s.messages.length > 2 ? "ies" : "y"})`}.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(true);
                    focusResults();
                  }}
                  className="font-medium text-teal-dark underline underline-offset-2"
                >
                  Continue it
                </button>
                <button type="button" onClick={clearSaved} className="text-muted underline underline-offset-2 hover:text-ink">
                  Delete it
                </button>
              </div>
            )}

            <p className="mt-6 max-w-[62ch] text-sm text-muted">
              Nothing is saved on a server, and phone numbers and emails are hidden before the AI reads the message.{" "}
              <a href="/accuracy" className="underline underline-offset-2 hover:text-ink">
                How accurate is it?
              </a>
            </p>
          </section>

          <aside>
            <h2 className="font-semibold">Or try an example</h2>
            <ul className="mt-4 space-y-2.5">
              {EXAMPLES.map((ex) => (
                <li key={ex.label}>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => {
                      setInput(ex.text);
                      review(ex.text);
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
          <h1 ref={resultsHeading} tabIndex={-1} className="sr-only">
            Review of the client&apos;s request, version {s.version}
          </h1>
          <aside className="flex flex-col gap-7 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-auto lg:pb-4">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className="font-semibold">The conversation</h2>
                <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
                  New review
                </button>
              </div>
              <div className="max-h-[42vh] overflow-auto pr-1">
                <Conversation
                  messages={final.messages}
                  points={final.points}
                  setAside={final.setAside}
                  activeId={activeId}
                  onPick={(id) => {
                    setActiveId(id);
                    setSlotFilter(null);
                    setStep("review");
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                Click a highlight to see why.
                {final.masked > 0 && ` ${final.masked} contact detail${final.masked > 1 ? "s were" : " was"} hidden.`}
              </p>

            </div>

            {/* On a phone the reply comes after the summary; on a wide screen it stays under the conversation. */}
            <div className="order-3 lg:order-none lg:-mt-3">
              <form
                className="rounded-2xl bg-white p-2 focus-within:ring-2 focus-within:ring-teal"
                onSubmit={(e) => {
                  e.preventDefault();
                  addReply();
                }}
              >
                <label htmlFor="reply" className="block px-2 pt-1 text-sm font-medium">
                  The client replied? Paste it here
                </label>
                <textarea
                  id="reply"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && addReply()}
                  rows={3}
                  placeholder="Paste what the client wrote back"
                  className="w-full resize-y rounded-xl bg-transparent px-2 py-1.5 font-serif text-[17px] placeholder:text-muted/70 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mist px-1 pt-2">
                  {s.history.length > 0 ? (
                    <button type="button" onClick={undoReply} disabled={Boolean(busy)} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
                      Undo last reply
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="submit" disabled={Boolean(busy)} className="rounded-lg bg-teal px-4 py-2 text-sm font-medium text-white hover:bg-teal-dark disabled:opacity-60">
                    {busy === "reply" ? "Updating…" : "Update the brief"}
                  </button>
                </div>
              </form>
              {error && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {error}
                </p>
              )}
            </div>

            <DecisionBoard type={final.projectType} slots={final.slots} selected={slotFilter} onSelect={pickSlot} runId={`${s.version}`} />

            <div className="space-y-2 text-sm">
              <label className="flex flex-wrap items-center gap-2 text-muted">
                Project type
                <select
                  value={final.projectType}
                  onChange={(e) => save({ ...s, projectType: e.target.value as ProjectType })}
                  className="rounded-md border border-line bg-white px-1.5 py-0.5 text-ink"
                >
                  {PROJECT_TYPES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label.toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              {s.result.notice && (
                <div role="status" className="rounded-lg bg-amber-soft px-3 py-2 text-amber-ink">
                  {s.result.notice}{" "}
                  <button type="button" onClick={() => setSettingsOpen(true)} className="font-medium underline underline-offset-2">
                    Open AI settings
                  </button>
                </div>
              )}
            </div>
          </aside>

          <section className="mt-10 lg:mt-0">
            {s.change && s.messages.length > 1 && <Changes change={s.change} version={s.version} onClose={() => save({ ...s, change: null })} />}

            <nav aria-label="Steps" className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1">
              {(
                [
                  ["review", "Review", `${final.points.filter((p) => !p.replacedBy).length} points`],
                  ["brief", "Brief", `version ${s.version}`],
                  ["questions", "Questions", `${toSend} to send`],
                ] as const
              ).map(([id, label, sub], n) => (
                <button
                  key={id}
                  type="button"
                  aria-current={step === id ? "step" : undefined}
                  onClick={() => setStep(id)}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left sm:px-3 ${step === id ? "bg-ink text-white" : "hover:bg-mist"}`}
                >
                  <span aria-hidden className={`hidden h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold sm:grid ${step === id ? "bg-white text-ink" : "bg-mist text-muted"}`}>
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
                    review={final}
                    activeId={activeId}
                    slotFilter={slotFilter}
                    onClearFilter={() => setSlotFilter(null)}
                    onPick={setActiveId}
                    onSet={(p, status) => save({ ...s, overrides: { ...s.overrides, [pointKey(p)]: status } })}
                    onDismissConflict={(k) => save({ ...s, dismissed: [...s.dismissed, k] })}
                  />
                  {!final.notARequest && <Next onClick={() => setStep("brief")} label="Next: the brief" />}
                </>
              )}
              {step === "brief" && (
                <>
                  <Brief review={final} version={s.version} edits={s.edits} setEdits={(edits) => save({ ...s, edits })} agreed={s.agreed} />
                  <Next onClick={() => setStep("questions")} label="Next: questions for the client" />
                </>
              )}
              {step === "questions" && (
                <Questions
                  questions={final.questions}
                  qe={s.qe}
                  setQe={(qe) => save({ ...s, qe })}
                  lang={s.lang ?? final.lang}
                  detected={final.lang}
                  setLang={(lang) => save({ ...s, lang })}
                  title={brief?.title ?? "Project brief"}
                />
              )}
            </div>
          </section>
        </main>
      )}

      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} settings={settings} onSave={saveSettings} sharedKey={sharedKey} />}
    </div>
  );
}

function Changes({ change, version, onClose }: { change: Change; version: number; onClose: () => void }) {
  const nothing = !change.settled.length && !change.changed.length && !change.reopened.length && !change.dropped.length;
  return (
    <div role="status" className="mb-5 rounded-xl border-l-4 border-teal bg-white px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{nothing ? "The reply didn't settle anything new" : `What the reply changed (now version ${version})`}</p>
        <button type="button" onClick={onClose} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
          Hide
        </button>
      </div>
      {nothing && <p className="text-sm text-muted">None of the open questions were answered in a way that can be confirmed. The questions are still there to send again.</p>}
      <ul className="mt-1 space-y-0.5 text-sm">
        {change.settled.map((c) => (
          <li key={`s${c.slot}`}>
            <span className="font-medium text-teal-dark">Settled</span> {c.label}: <span className="font-serif italic">&ldquo;{c.value}&rdquo;</span>
          </li>
        ))}
        {change.changed.map((c) => (
          <li key={`c${c.slot}`}>
            <span className="font-medium">Changed</span> {c.label}: <s className="text-muted">{c.from}</s> → <span className="font-serif italic">&ldquo;{c.to}&rdquo;</span>
          </li>
        ))}
        {change.dropped.map((p) => (
          <li key={`d${p.id}`}>
            <span className="font-medium">Not wanted</span> <span className="font-serif italic">&ldquo;{p.quote}&rdquo;</span>
          </li>
        ))}
        {change.reopened.map((c) => (
          <li key={`r${c.slot}`}>
            <span className="font-medium text-amber-ink">Open again</span> {c.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Next({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-5">
      <button type="button" onClick={onClick} className="rounded-xl bg-teal px-5 py-2.5 font-medium text-white hover:bg-teal-dark">
        {label}
      </button>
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
