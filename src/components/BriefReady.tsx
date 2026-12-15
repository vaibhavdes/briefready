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
import Brief, { type Agreed } from "./Brief";
import { createInbox, newKey, readInbox, seal, unseal, when, type Arrived, type Inbox } from "@/lib/inbox";
import Conversation from "./Conversation";
import Questions, { NO_QE, selected, type QuestionEdits } from "./Questions";
import DecisionBoard from "./Readiness";
import Review from "./Review";
import MediaInput, { pastedImages, type Source } from "./MediaInput";
import Settings from "./Settings";
import { Icon, type IconName } from "./Icon";
import HomePreview from "./HomePreview";

type Step = "review" | "brief" | "questions";
type Msg = { role: "request" | "reply"; text: string; from?: Source };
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
  agreed: Agreed | null;
  /** Where the client's answers and sign-off arrive, when the server store is on. */
  inbox?: Inbox | null;
  /** The last mailbox message already dealt with. */
  seen?: number;
  /** An encrypted copy on the server, to open this review on another device. */
  cloud?: { id: string; key: string; w: string } | null;
};
type Cloud = NonNullable<Saved["cloud"]>;

const EMPTY: Saved = { v: 3, messages: [], result: null, overrides: {}, dismissed: [], edits: NO_EDITS, qe: NO_QE, lang: null, projectType: null, version: 1, change: null, history: [], sentType: null, agreed: null };
const SESSION_KEY = "briefready:v3";
const SETTINGS_KEY = "briefready:ai";
// What is being typed, so a refresh in the middle of a review loses nothing.
const DRAFT_KEY = "briefready:draft";
type Draft = { input: string; reply: string };
const MAX_TEXT = 6000;

// What the home page says the product does. Each line is something the app really does today.
const FEATURES: { name: string; text: string; icon: IconName; media?: boolean }[] = [
  { name: "The client's words behind every point", icon: "quote", text: "Every point links to the exact words the client used." },
  { name: "Twelve decisions checked", icon: "grid", text: "Goal, size, budget, deadline and eight more, for each kind of project." },
  { name: "Vague words and risky terms", icon: "flag", text: "\"Modern\", \"jaldi\", \"unlimited revisions\", each with a safer term to suggest." },
  { name: "Things that can't all be true", icon: "clash", text: "A long list due tomorrow, or a budget too small, flagged before you quote." },
  { name: "Questions ready to send", icon: "ask", text: "Most important first, in English, Hinglish or Hindi, ready for WhatsApp." },
  { name: "An answer link for the client", icon: "phone", text: "The client taps answers on their phone. No account needed." },
  { name: "A brief you can edit and get signed", icon: "sign", text: "Shows what's the client's, yours or still open. Signed, with a receipt." },
  { name: "Screenshots and voice notes", icon: "mic", text: "Turned into text you can check before the review.", media: true },
  { name: "Works with or without AI", icon: "sliders", text: "The rules give a full review. AI adds a second read." },
];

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
  const [sharedModels, setSharedModels] = useState<{ label: string; model: string }[]>([]);
  const [media, setMedia] = useState(false);
  const [store, setStore] = useState(false);
  const [arrived, setArrived] = useState<(Arrived & { problem?: string })[]>([]);
  const [cloudLink, setCloudLink] = useState<"" | "making" | "failed" | string>("");
  // Where the text in each box came from, when it wasn't typed: shown until it is reviewed.
  const [from, setFrom] = useState<{ input?: { from: Source; note: string }; reply?: { from: Source; note: string } }>({});
  const [pasted, setPasted] = useState<{ box: "input" | "reply"; files: File[]; n: number } | null>(null);
  const abort = useRef<AbortController | null>(null);
  // Guards against a double click: state updates only after the next render, a ref at once.
  const inFlight = useRef(false);
  // After a review, keyboard and screen-reader users land on the results, not the page top.
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const focusResults = () => requestAnimationFrame(() => resultsHeading.current?.focus());

  useEffect(() => {
    fetch("/api/analyze")
      .then((r) => r.json())
      .then((d) => {
        setSharedKey(Boolean(d.sharedKey));
        if (Array.isArray(d.models)) setSharedModels(d.models);
        setMedia(Boolean(d.media));
        setStore(Boolean(d.store));
      })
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
  // For updates that arrive later (the mailbox, the server copy), so they never undo newer changes.
  function patch(fn: (x: Saved) => Saved) {
    setS((x) => {
      const next = fn(x);
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  const final = useMemo(
    () => (s.result ? finalise(s.result.review, s.overrides, { projectType: s.projectType ?? undefined, lang: s.lang ?? undefined, dismissed: s.dismissed }) : null),
    [s.result, s.overrides, s.projectType, s.lang, s.dismissed],
  );

  // Everything the timers below need, always current.
  const latest = useRef({ s, final });
  useEffect(() => {
    latest.current = { s, final };
  });

  // Each review gets a mailbox, so the client's answers and sign-off come straight back.
  // A link copied while the mailbox is being made waits for it, so it never goes out without one.
  const hasResult = Boolean(s.result);
  const making = useRef<Promise<Inbox | null> | null>(null);
  useEffect(() => {
    if (!store || !hasResult || s.inbox) return;
    let live = true;
    const p = createInbox();
    making.current = p;
    p.then((inbox) => live && inbox && patch((x) => (x.result && !x.inbox ? { ...x, inbox, seen: 0 } : x)));
    return () => {
      live = false;
    };
  }, [store, hasResult, s.inbox]);
  const getInbox = async () => latest.current?.s.inbox ?? (store && making.current ? await making.current : null);

  // Checks the mailbox when the page is open: on focus and every 15 seconds.
  const inboxId = s.inbox?.id;
  useEffect(() => {
    if (!inboxId) return;
    let stop = false;
    async function check() {
      const { s: cur, final: fin } = latest.current;
      if (stop || !cur.inbox || document.visibilityState === "hidden") return;
      const evs = await readInbox(cur.inbox, cur.seen ?? 0);
      // The mailbox expired: drop it so a new one is made, and new links reach you again.
      if (evs === "gone") {
        const gone = cur.inbox.id;
        if (!stop) patch((x) => (x.inbox?.id === gone ? { ...x, inbox: null, seen: 0 } : x));
        return;
      }
      if (stop || !evs?.length) return;
      const code = fin ? await briefCode(briefPayload(buildBrief(fin, cur.edits), cur.version)) : "";
      const agreed = evs.filter((e) => e.t === "agreed");
      const ok = agreed.filter((e) => e.t === "agreed" && e.code === code).at(-1);
      if (ok && ok.t === "agreed") patch((x) => ({ ...x, agreed: { version: ok.version, code: ok.code, name: ok.name, at: ok.at, receipt: ok.receipt } }));
      const notes = evs.map((e) =>
        e.t === "agreed" && e.code !== code
          ? { ...e, problem: `${e.name} agreed to version ${e.version} (code ${e.code}), but the brief has changed since. Send them the new link.` }
          : e,
      );
      setArrived((a) => [...a.filter((x) => !notes.some((n) => n.n === x.n)), ...notes]);
      const last = Math.max(...evs.map((e) => e.n));
      // Answers wait for you to add them; a sign-off is recorded straight away.
      const firstAnswer = evs.find((e) => e.t === "answers");
      patch((x) => ({ ...x, seen: Math.max(x.seen ?? 0, firstAnswer ? firstAnswer.n - 1 : last) }));
    }
    check();
    const t = setInterval(check, 15_000);
    const onFocus = () => check();
    window.addEventListener("focus", onFocus);
    return () => {
      stop = true;
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [inboxId]);

  // Keeps the server copy up to date, a few seconds after each change.
  useEffect(() => {
    if (!s.cloud || !s.result) return;
    const cloud = s.cloud;
    const t = setTimeout(async () => {
      try {
        const { cloud: _c, ...rest } = latest.current.s;
        void _c;
        await fetch(`/api/saved/${cloud.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ w: cloud.w, d: await seal(cloud.key, rest) }) });
      } catch {
        // The copy in this browser is still there; the next change tries again.
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [s]);

  // Opening a link to a review saved from another device.
  useEffect(() => {
    const m = window.location.hash.match(/^#open=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{22})$/);
    if (!m) return;
    const cloud: Cloud = { id: m[1], key: m[2], w: m[3] };
    history.replaceState(null, "", window.location.pathname);
    fetch(`/api/saved/${cloud.id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("gone"))))
      .then(async ({ d }) => {
        const x = { ...EMPTY, ...(await unseal<Saved>(cloud.key, d)) };
        if (x.v !== 3 || !x.result) throw new Error("bad");
        const cur = latest.current.s;
        if (cur.result && cur.cloud?.id !== cloud.id && !window.confirm("Open the review from the link? It replaces the review saved in this browser.")) return;
        const review = reviewThread({ messages: x.messages, projectType: x.sentType ?? null, ai: x.result.drafts ?? {} });
        save({ ...x, result: { ...x.result, review }, cloud });
        setOpen(true);
        setStep("review");
      })
      .catch(() => setError("That review link has expired or doesn't work. Copies on the server are kept for 30 days after the last change."));
    // Runs once, on load.
  }, []);

  async function shareCopy() {
    if (!s.result) return;
    setCloudLink("making");
    try {
      let cloud = s.cloud;
      if (!cloud) {
        const key = newKey();
        const { cloud: _c, ...rest } = s;
        void _c;
        const res = await fetch("/api/saved", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ d: await seal(key, rest) }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        cloud = { id: data.id, key, w: data.w };
        patch((x) => ({ ...x, cloud }));
      }
      setCloudLink(`${window.location.origin}/#open=${cloud.id}.${cloud.key}.${cloud.w}`);
    } catch {
      setCloudLink("failed");
    }
  }

  async function stopSharing() {
    const c = s.cloud;
    if (!c) return;
    await fetch(`/api/saved/${c.id}?w=${c.w}`, { method: "DELETE" }).catch(() => {});
    patch((x) => ({ ...x, cloud: null }));
    setCloudLink("");
  }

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
      const messages: Msg[] = [{ role: "request", text: t, ...(from.input && { from: from.input.from }) }];
      const result = await post({ messages, projectType: chosenType === "auto" ? null : chosenType, ai: settings }, abort.current.signal);
      const sentType = chosenType === "auto" ? null : chosenType;
      save({ ...EMPTY, messages, result, projectType: sentType, sentType });
      setOpen(true);
      focusResults();
      setStep("review");
      setActiveId(null);
      setSlotFilter(null);
      keep({ input: "", reply: "" });
      setFrom({});
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(failMessage(e));
    } finally {
      clearTimeout(timer);
      inFlight.current = false;
      setBusy("");
    }
  }

  async function addReply(text = reply, fromInbox?: number) {
    if (inFlight.current || !s.result || !final) return;
    const t = text.trim();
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
      const messages: Msg[] = [...s.messages, { role: "reply", text: t, ...(!fromInbox && from.reply && { from: from.reply.from }) }];
      const projectType = s.projectType ?? s.result.review.projectType;
      const result = await post({ messages, projectType, ai: settings, drafts: s.result.drafts }, abort.current.signal);
      const after = finalise(result.review, s.overrides, { projectType, lang: s.lang ?? undefined, dismissed: s.dismissed });
      const snapshot: Snapshot = { messages: s.messages, result: s.result, version: s.version, change: s.change, sentType: s.sentType };
      save({
        ...s,
        messages,
        result,
        projectType,
        sentType: projectType,
        version: s.version + 1,
        change: diff(final, after),
        history: [...s.history, snapshot].slice(-5),
        ...(fromInbox && { seen: Math.max(s.seen ?? 0, fromInbox) }),
      });
      if (fromInbox) setArrived((a) => a.filter((x) => x.n !== fromInbox));
      else {
        setReply("");
        setFrom((f) => ({ ...f, reply: undefined }));
      }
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

  const [copiedCloud, setCopiedCloud] = useState(false);
  const copyText = (t: string) =>
    navigator.clipboard.writeText(t).then(() => {
      setCopiedCloud(true);
      setTimeout(() => setCopiedCloud(false), 2500);
    });
  const ownSarvam = settings.provider === "sarvam" && settings.apiKey ? settings.apiKey : undefined;
  const canRead = media || Boolean(ownSarvam);
  const addTo = (box: "input" | "reply") => (text: string, src: Source, note: string) => {
    const cur = box === "input" ? input : reply;
    const next = cur.trim() ? `${cur.trimEnd()}\n\n${text}` : text;
    if (box === "input") setInput(next);
    else setReply(next);
    setFrom((f) => ({ ...f, [box]: { from: src, note } }));
  };
  const onPaste = (box: "input" | "reply") => (e: React.ClipboardEvent) => {
    const files = pastedImages(e);
    if (files.length && canRead) {
      e.preventDefault();
      setPasted((p) => ({ box, files, n: (p?.n ?? 0) + 1 }));
    }
  };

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
            <h1 className="max-w-[19ch] text-[2.4rem] font-semibold leading-[1.06] tracking-[-0.025em] sm:text-[3.2rem]">
              Find out what the client actually asked for, before it costs you time.
            </h1>
            <p className="mt-4 max-w-[52ch] text-[17px] text-muted">
              {canRead ? "Paste a WhatsApp message, email or call notes, or add a screenshot or voice note." : "Paste a WhatsApp message, email or call notes."} See what&apos;s agreed,
              vague or missing, with the questions to send back.
            </p>
            <div className="mt-4 text-sm">
              <p className="flex flex-wrap items-center gap-1.5">
                <span className="text-muted">Reads</span>
                {["English", "Hinglish", "हिन्दी"].map((l) => (
                  <span key={l} className="rounded-full bg-teal-soft px-2.5 py-0.5 font-medium text-teal-dark">
                    {l}
                  </span>
                ))}
              </p>
            </div>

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
                  onPaste={onPaste("input")}
                  onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && review()}
                  rows={6}
                  aria-describedby="request-help"
                  placeholder={canRead ? "Paste the WhatsApp message, email or call notes here, or add a screenshot or voice note" : "Paste the WhatsApp message, email or call notes here"}
                  className="w-full resize-y rounded-xl bg-transparent px-3 py-2.5 font-serif text-[19px] leading-relaxed placeholder:text-muted/70 focus:outline-none"
                />
                {from.input && input.trim() && (
                  <p role="status" className="mx-2 mb-2 rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber-ink">
                    {from.input.note}
                  </p>
                )}
                {canRead && (
                  <div className="border-t border-mist px-0.5 py-1">
                    <MediaInput onText={addTo("input")} disabled={Boolean(busy)} ownKey={ownSarvam} pasted={pasted?.box === "input" ? pasted : null} />
                  </div>
                )}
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
              <span aria-hidden>* </span>
              {usingAi ? (
                <>
                  Read by rules and{" "}
                  {settings.apiKey ? (
                    <strong className="font-semibold text-ink">
                      {PROVIDERS[settings.provider].label}
                      {settings.model && ` (${settings.model})`}
                    </strong>
                  ) : sharedModels.length ? (
                    <>
                      <strong className="font-semibold text-ink">
                        {sharedModels[0].label} ({sharedModels[0].model})
                      </strong>
                      {sharedModels[1] && `, with ${sharedModels[1].label} as backup`}
                    </>
                  ) : (
                    "an AI"
                  )}
                  . Phone numbers and emails are hidden first.{" "}
                </>
              ) : (
                "Read by rules only; no AI sees it. "
              )}
              {canRead &&
                (usingAi && !settings.apiKey && sharedModels[0]?.label === "Sarvam AI" ? (
                  "Sarvam also turns screenshots and voice notes into text. "
                ) : (
                  <>
                    <strong className="font-semibold text-ink">Sarvam AI</strong> turns screenshots and voice notes into text.{" "}
                  </>
                ))}
              Reviews stay in this browser{store && "; client replies are encrypted so our server can't read them"}.{" "}
              <a href="/accuracy" className="underline underline-offset-2 hover:text-ink">
                How accurate is it?
              </a>
            </p>
          </section>

          <aside>
            <h2 className="font-semibold">Or try an example</h2>
            <p className="mt-1 text-sm text-muted">Pick one to review it.</p>
            {/* On wide screens with a mouse the list drifts upward; it stops under the pointer or keyboard focus. */}
            <div className="drift-box mt-4">
              <div className="drift">
                {[0, 1].map((copy) => (
                  // The second copy only makes the loop seamless: hidden from screen readers and the keyboard.
                  <ul key={copy} aria-hidden={copy === 1 || undefined} inert={copy === 1} className={copy === 1 ? "drift-copy" : undefined}>
                    {EXAMPLES.map((ex) => (
                      <li key={ex.label} className="pb-2.5">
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
                ))}
              </div>
            </div>
          </aside>

          <HomePreview />

          <section aria-labelledby="h-what" className="border-t border-line pt-10 lg:col-span-2">
            <h2 id="h-what" className="font-semibold">
              What it does
            </h2>
            <dl className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.filter((f) => canRead || !f.media).map((f) => (
                <div key={f.name}>
                  <dt className="flex items-center gap-3 font-medium">
                    <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-soft text-teal-dark">
                      <Icon name={f.icon} size={18} />
                    </span>
                    {f.name}
                  </dt>
                  <dd className="mt-1 max-w-[46ch] pl-12 text-[15px] text-muted">{f.text}</dd>
                </div>
              ))}
            </dl>
          </section>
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
                  sources={s.messages.map((m) => m.from)}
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
              {store && (
                <div className="mt-2 text-sm">
                  {cloudLink && cloudLink !== "making" && cloudLink !== "failed" ? (
                    <div className="rounded-lg bg-white px-3 py-2">
                      <p className="text-xs text-muted">Open this link on your phone or another computer. It stays in step with this one for 30 days after the last change.</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3">
                        <button type="button" onClick={() => copyText(cloudLink)} className="inline-flex items-center gap-1.5 font-medium text-teal-dark underline underline-offset-2">
                          <Icon name={copiedCloud ? "check" : "link"} size={14} />
                          {copiedCloud ? "Link copied" : "Copy the link"}
                        </button>
                        <button type="button" onClick={stopSharing} className="text-muted underline underline-offset-2 hover:text-ink">
                          Delete the server copy
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" onClick={shareCopy} disabled={cloudLink === "making"} className="text-muted underline underline-offset-2 hover:text-ink">
                      {cloudLink === "making" ? "Making a link…" : cloudLink === "failed" ? "Couldn't make a link. Try again" : "Open this review on another device"}
                    </button>
                  )}
                </div>
              )}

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
                  onPaste={onPaste("reply")}
                  onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && addReply()}
                  rows={3}
                  placeholder="Paste what the client wrote back"
                  className="w-full resize-y rounded-xl bg-transparent px-2 py-1.5 font-serif text-[17px] placeholder:text-muted/70 focus:outline-none"
                />
                {from.reply && reply.trim() && (
                  <p role="status" className="mx-1 mb-2 rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber-ink">
                    {from.reply.note}
                  </p>
                )}
                {canRead && <MediaInput onText={addTo("reply")} disabled={Boolean(busy)} ownKey={ownSarvam} pasted={pasted?.box === "reply" ? pasted : null} compact />}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mist px-1 pt-2">
                  {s.history.length > 0 ? (
                    <button type="button" onClick={undoReply} disabled={Boolean(busy)} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
                      Undo last reply
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="submit" disabled={Boolean(busy)} className="inline-flex items-center gap-2 rounded-lg bg-teal px-4 py-2 text-sm font-medium text-white hover:bg-teal-dark disabled:opacity-60">
                    <Icon name="update" size={15} />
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
            {arrived.map((e) => (
              <div key={e.n} role="status" className={`mb-4 rounded-xl border-l-4 px-4 py-3 ${e.problem ? "border-amber bg-amber-soft text-amber-ink" : "border-teal bg-white"}`}>
                {e.t === "answers" ? (
                  <>
                    <p className="font-semibold">The client sent their answers</p>
                    <p className="text-xs text-muted">{when(e.at)}</p>
                    <p className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap font-serif text-[15px]">{e.text}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <button type="button" disabled={Boolean(busy)} onClick={() => addReply(e.text, e.n)} className="rounded-lg bg-teal px-4 py-2 text-sm font-medium text-white hover:bg-teal-dark disabled:opacity-60">
                        {busy === "reply" ? "Updating…" : "Add to the conversation"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setArrived((a) => a.filter((x) => x.n !== e.n));
                          patch((x) => ({ ...x, seen: Math.max(x.seen ?? 0, e.n) }));
                        }}
                        className="text-sm text-muted underline underline-offset-2 hover:text-ink"
                      >
                        Ignore
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm">
                      {e.problem ?? (
                        <>
                          <span className="font-semibold">{e.name} agreed to the brief</span>, version {e.version}, on {when(e.at)}.
                        </>
                      )}
                    </p>
                    <button type="button" onClick={() => setArrived((a) => a.filter((x) => x.n !== e.n))} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
                      Hide
                    </button>
                  </div>
                )}
              </div>
            ))}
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
                    onSet={(ps, status) => save({ ...s, overrides: { ...s.overrides, ...Object.fromEntries(ps.map((p) => [pointKey(p), status])) } })}
                    onDismissConflict={(k) => save({ ...s, dismissed: [...s.dismissed, k] })}
                  />
                  {!final.notARequest && <Next onClick={() => setStep("brief")} label="Next: the brief" />}
                </>
              )}
              {step === "brief" && (
                <>
                  <Brief review={final} version={s.version} edits={s.edits} setEdits={(edits) => save({ ...s, edits })} agreed={s.agreed} inbox={s.inbox} getInbox={getInbox} />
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
                  inbox={s.inbox}
                  waiting={store && !s.inbox}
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
