"use client";

import { useEffect, useState } from "react";
import { answersText, readAnswerLink, type AnswerPayload } from "@/lib/answerLink";
import type { Lang } from "@/lib/engine/types";
import { sendToInbox, splitInbox, type Inbox } from "@/lib/inbox";
import { useCopy } from "./useCopy";
import { expandHash } from "@/lib/shortLink";

type Words = { intro: string; other: string; copy: string; copied: string; share: string; after: string; none: string; bad: string; badHelp: string; progress: (a: number, n: number) => string; direct: string; sending: string; sent: string; failed: string; again: string };
const T: Record<Lang, Words> = {
  en: {
    intro: "Your freelancer has a few questions before they quote. Tap an answer or type your own. Skip any you're not sure about.",
    other: "Or type your answer",
    copy: "Copy my answers",
    copied: "Copied. Paste it into your chat with them.",
    share: "Send my answers",
    after: "Then paste them into your chat with the freelancer.",
    none: "Answer at least one question first.",
    bad: "This link doesn't work",
    badHelp: "It may have expired, or been cut off when it was copied. Ask the freelancer to send it again.",
    progress: (a, n) => `${a} of ${n} answered`,
    direct: "Your answers go straight to your freelancer.",
    sending: "Sending…",
    sent: "Sent. Your freelancer can see your answers now.",
    failed: "Couldn't send. Copy your answers and paste them into your chat instead.",
    again: "Send again",
  },
  hinglish: {
    intro: "Quote bhejne se pehle aapke freelancer ke kuch sawaal hain. Jawab chuniye ya khud likhiye. Jo pata na ho, chhod dijiye.",
    other: "Ya apna jawab likhiye",
    copy: "Mere jawab copy karo",
    copied: "Copy ho gaya. Ab chat mein paste kar dijiye.",
    share: "Jawab bhejo",
    after: "Phir freelancer ki chat mein paste kar dijiye.",
    none: "Pehle kam se kam ek jawab dijiye.",
    bad: "Yeh link kaam nahi kar raha",
    badHelp: "Copy karte waqt link kat gaya hoga. Freelancer se dobara bhejne ko kahiye.",
    progress: (a, n) => `${n} mein se ${a} jawab diye`,
    direct: "Aapke jawab seedhe freelancer tak pahunchenge.",
    sending: "Bhej rahe hain…",
    sent: "Bhej diya. Aapke freelancer ko jawab mil gaye.",
    failed: "Bhej nahi paaye. Jawab copy karke chat mein paste kar dijiye.",
    again: "Dobara bhejo",
  },
  hi: {
    intro: "कोटेशन से पहले आपके फ़्रीलांसर के कुछ सवाल हैं। जवाब चुनिए या खुद लिखिए। जो पता न हो, छोड़ दीजिए।",
    other: "या अपना जवाब लिखिए",
    copy: "मेरे जवाब कॉपी करें",
    copied: "कॉपी हो गया। अब चैट में पेस्ट कर दीजिए।",
    share: "जवाब भेजें",
    after: "फिर फ़्रीलांसर की चैट में पेस्ट कर दीजिए।",
    none: "पहले कम से कम एक जवाब दीजिए।",
    bad: "यह लिंक काम नहीं कर रहा",
    badHelp: "कॉपी करते समय लिंक कट गया होगा। फ़्रीलांसर से दोबारा भेजने को कहिए।",
    progress: (a, n) => `${n} में से ${a} जवाब दिए`,
    direct: "आपके जवाब सीधे फ़्रीलांसर तक पहुँचेंगे।",
    sending: "भेज रहे हैं…",
    sent: "भेज दिया। आपके फ़्रीलांसर को जवाब मिल गए।",
    failed: "भेज नहीं पाए। जवाब कॉपी करके चैट में पेस्ट कर दीजिए।",
    again: "दोबारा भेजें",
  },
};

export default function AnswerForm() {
  const [p, setP] = useState<AnswerPayload | null | undefined>(undefined);
  const [answers, setAnswers] = useState<string[]>([]);
  const [warn, setWarn] = useState("");
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [sent, setSent] = useState<"" | "sending" | "sent" | "failed">("");
  const { copied, copy } = useCopy();

  useEffect(() => {
    const read = async () => {
      const hash = (await expandHash(window.location.hash)) ?? "";
      const x = await readAnswerLink(hash);
      setP(x);
      setInbox(splitInbox(hash).inbox);
      setAnswers(x ? x.q.map(() => "") : []);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (p === undefined) return null;
  if (p === null) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-2xl font-semibold">{T.en.bad}</h1>
        <p className="mt-2 text-muted">{T.en.badHelp}</p>
      </main>
    );
  }

  const t = T[p.l];
  const done = answers.filter((a) => a.trim()).length;
  const text = answersText(p, answers);
  const set = (i: number, v: string) => {
    setAnswers(answers.map((a, j) => (j === i ? v : a)));
    if (sent === "sent") setSent("");
  };

  async function send() {
    if (!done) return setWarn(t.none);
    setWarn("");
    if (inbox) {
      setSent("sending");
      try {
        await sendToInbox(inbox, { t: "answers", text });
        setSent("sent");
      } catch {
        setSent("failed");
      }
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // Cancelled or not allowed: fall back to copying.
      }
    }
    copy("answers", text);
  }

  return (
    <main lang={p.l === "hi" ? "hi" : "en"} className="mx-auto max-w-xl px-5 pb-24 pt-10">
      <h1 className="text-2xl font-semibold leading-tight">{p.t}</h1>
      <p className="mt-2 text-muted">{t.intro}</p>
      <ol className="mt-6 space-y-4">
        {p.q.map(([q, opts], i) => (
          <li key={i} className="rounded-2xl bg-white px-4 py-3.5">
            <fieldset>
              <legend className="font-medium">
                {i + 1}. {q}
              </legend>
              {opts.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {opts.map((o) => (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={answers[i] === o}
                      onClick={() => set(i, answers[i] === o ? "" : o)}
                      className={`rounded-full border px-3.5 py-1.5 text-sm ${answers[i] === o ? "border-teal bg-teal text-white" : "border-line bg-white hover:border-ink"}`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              )}
              <label className="mt-2.5 block">
                <span className="sr-only">{t.other}</span>
                <input
                  value={opts.includes(answers[i]) ? "" : answers[i]}
                  onChange={(e) => set(i, e.target.value)}
                  maxLength={300}
                  placeholder={t.other}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 focus:border-teal focus:outline-none"
                />
              </label>
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="sticky bottom-0 -mx-5 mt-6 bg-mist/95 px-5 py-4 backdrop-blur">
        <p className="mb-2 text-sm text-muted" aria-live="polite">
          {t.progress(done, p.q.length)}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={send} disabled={sent === "sending"} className="flex-1 rounded-xl bg-teal px-4 py-3 font-medium text-white hover:bg-teal-dark disabled:opacity-60">
            {sent === "sending" ? t.sending : sent === "sent" ? t.again : copied === "answers" ? t.copied : t.share}
          </button>
          <button type="button" onClick={() => (done ? copy("answers", text) : setWarn(t.none))} className="rounded-xl border border-line bg-white px-4 py-3 text-sm hover:border-ink">
            {t.copy}
          </button>
        </div>
        <p role={warn || sent === "failed" ? "alert" : "status"} className={`mt-2 text-sm ${warn || sent === "failed" ? "text-red-700" : sent === "sent" ? "font-medium text-teal-dark" : "text-muted"}`}>
          {warn || (sent === "sent" ? t.sent : sent === "failed" ? t.failed : inbox ? t.direct : t.after)}
        </p>
      </div>
    </main>
  );
}
