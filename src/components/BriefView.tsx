"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TBC, type Source } from "@/lib/brief";
import { agreementText, briefCode, readBriefLink, type BriefPayload } from "@/lib/briefLink";
import { receiptLink, sendToInbox, splitInbox, when, type Inbox } from "@/lib/inbox";
import { useCopy } from "./useCopy";
import { Icon } from "./Icon";
import { expandHash } from "@/lib/shortLink";

const TAG: Record<Source, { text: string; cls: string }> = {
  client: { text: "You said", cls: "bg-teal-soft text-teal-dark" },
  you: { text: "Added by the freelancer", cls: "bg-indigo-soft text-indigo" },
  tbc: { text: "Needs your answer", cls: "state-missing" },
};

export default function BriefView() {
  const [p, setP] = useState<BriefPayload | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [name, setName] = useState("");
  const [signed, setSigned] = useState<{ at: number; receipt?: string } | null>(null);
  const [state, setState] = useState<"" | "sending" | "failed">("");
  const { copied, copy } = useCopy();

  useEffect(() => {
    const read = async () => {
      const hash = (await expandHash(window.location.hash)) ?? "";
      const x = await readBriefLink(hash);
      setP(x);
      setInbox(splitInbox(hash).inbox);
      setSigned(null);
      setCode(x ? await briefCode(x) : "");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (p === undefined) return <main className="mx-auto max-w-2xl px-5 pt-16 text-muted">Opening the brief…</main>;
  if (p === null) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-2xl font-semibold">This link doesn&apos;t work</h1>
        <p className="mt-2 text-muted">It may have expired, or been cut off when it was copied. Ask for the brief link again.</p>
      </main>
    );
  }

  const open = p.f.filter(([, value]) => value === TBC).length;
  const agree = agreementText(p, code);

  async function signOff(e: React.FormEvent) {
    e.preventDefault();
    if (!inbox || !p || !code || name.trim().length < 2) return;
    setState("sending");
    try {
      setSigned(await sendToInbox(inbox, { t: "agreed", version: p.n, code, name: name.trim(), title: p.t }));
      setState("");
    } catch {
      setState("failed");
    }
  }

  async function sendAgreement() {
    if (navigator.share) {
      try {
        await navigator.share({ text: agree });
        return;
      } catch {
        // Cancelled or not allowed: fall back to copying.
      }
    }
    copy("agree", agree);
  }

  return (
    <main className="mx-auto max-w-2xl px-5 pb-20 pt-10 print:max-w-none print:px-0 print:pt-0">
      <p className="text-sm text-muted">
        Version {p.n}
        {code && <span className="hidden print:inline"> · check code {code}</span>}
        {open > 0 ? `. ${open} ${open === 1 ? "point still needs" : "points still need"} your answer.` : ". Every point is settled."}
      </p>
      <h1 className="mt-1 font-serif text-3xl leading-tight">{p.t}</h1>

      <dl className="mt-6 divide-y divide-line border-y border-line">
        {p.f.map(([label, value, source, quotes]) => (
          <div key={label} className="break-inside-avoid py-3 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt className="font-medium">{label}</dt>
            <dd>
              <p className={`whitespace-pre-wrap ${value === TBC ? "italic text-muted" : ""}`}>{value}</p>
              {!(source === "tbc" && value === TBC) && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${TAG[source].cls}`}>{TAG[source].text}</span>
                  {source === "client" && quotes.length > 0 && <span className="font-serif text-[14px] italic text-muted">{quotes.map((q) => `“${q}”`).join(", ")}</span>}
                </p>
              )}
            </dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-8 font-serif text-xl">Deliverables checklist</h2>
      <ul className="mt-3 space-y-1.5">
        {p.r.length === 0 && <li className="text-sm italic text-muted">Nothing confirmed yet. {TBC}.</li>}
        {p.r.map(([text, source], i) => (
          <li key={i} className="flex items-center gap-2">
            <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-sm border border-ink/40" />
            <span className="flex-1">{text}</span>
            {source === "you" && <span className={`rounded-full px-2 py-0.5 text-xs ${TAG.you.cls}`}>{TAG.you.text}</span>}
          </li>
        ))}
      </ul>

      <section aria-labelledby="h-agree" className="mt-10 rounded-2xl bg-white px-5 py-4 print:hidden">
        <h2 id="h-agree" className="font-semibold">
          Is this what you want?
        </h2>
        <p className="mt-1 text-sm text-muted">
          {open > 0
            ? "Some points still need your answer. You can agree to the rest now."
            : "If everything above is right, let them know."}
        </p>
        {inbox && signed ? (
          <div role="status" className="mt-3 rounded-xl bg-teal-soft px-4 py-3 text-teal-dark">
            <p className="font-medium">
              {name.trim()} agreed to version {p.n} on {when(signed.at)}.
            </p>
            <p className="mt-1 text-sm">Your freelancer has been told. The time comes from BriefReady&apos;s server, not your device.</p>
            {signed.receipt && (
              <a href={receiptLink(window.location.origin, signed.receipt, inbox.key)} className="mt-2 inline-block text-sm font-medium underline underline-offset-2">
                Open your receipt
              </a>
            )}
          </div>
        ) : inbox ? (
          <form onSubmit={signOff} className="mt-3">
            <label htmlFor="signer" className="block text-sm font-medium">
              Your full name
            </label>
            <div className="mt-1 flex flex-wrap gap-2">
              <input
                id="signer"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
                minLength={2}
                maxLength={80}
                className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2 focus:border-teal focus:outline-none"
              />
              <button type="submit" disabled={!code || state === "sending" || name.trim().length < 2} className="rounded-lg bg-teal px-4 py-2 font-medium text-white hover:bg-teal-dark disabled:opacity-60">
                {state === "sending" ? "Sending…" : `I agree to version ${p.n}`}
              </button>
            </div>
            <p className={`mt-2 text-sm ${state === "failed" ? "text-red-700" : "text-muted"}`} role={state === "failed" ? "alert" : undefined}>
              {state === "failed"
                ? "Couldn't send. Copy the agreement below and paste it into your chat instead."
                : "Your name, this version and the time are recorded, and your freelancer is told straight away."}
            </p>
            <button type="button" disabled={!code} onClick={sendAgreement} className="mt-1 text-sm text-muted underline underline-offset-2 hover:text-ink">
              {copied === "agree" ? "Copied. Paste it into your chat." : "Or copy the agreement to send yourself"}
            </button>
          </form>
        ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={!code} onClick={sendAgreement} className="rounded bg-teal px-4 py-2 text-white hover:bg-teal-dark disabled:opacity-60">
            {copied === "agree" ? "Copied. Paste it into your chat." : "I agree, send it back"}
          </button>
          {code && (
            <a href={`https://wa.me/?text=${encodeURIComponent(agree)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded border border-line px-4 py-2 hover:border-ink">
              <Icon name="chat" />
              Send on WhatsApp
            </a>
          )}
        </div>
        )}
        {code && <p className="mt-2 text-xs text-muted">Check code for this version: {code}</p>}
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3 print:hidden">
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded border border-line bg-white px-4 py-2 hover:border-ink">
          <Icon name="print" />
          Print or save as PDF
        </button>
        <p className="text-sm text-muted">
          Made with{" "}
          <Link href="/" className="underline underline-offset-2 hover:text-ink">
            BriefReady
          </Link>

        </p>
      </div>
    </main>
  );
}
