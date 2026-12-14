import type { Metadata } from "next";
import Link from "next/link";
import summary from "../../../eval/results/summary.json";

export const metadata: Metadata = {
  title: "How accurate is BriefReady?",
  description: "How BriefReady scores on 50 hand-labelled client messages in English, Hinglish and Hindi.",
};

type Row = (typeof summary.rows)[number];

const NAME: Record<string, string> = {
  "BriefReady now, with Sarvam": "BriefReady",
  "BriefReady now, with Groq": "BriefReady with its backup AI",
  "BriefReady now, rules only": "BriefReady with no AI",
  "Sarvam on its own": "Sarvam AI on its own",
  "Groq on its own": "Groq AI on its own",
  "Round 2 engine, rules only": "The earlier BriefReady",
};

const KIND: Record<string, string> = {
  confirmed: "Agreed points found",
  unclear: "Vague points found",
  missing: "Missing decisions found",
  excluded: "\u201cNot wanted\u201d caught",
  optional: "Wishes caught",
  conflict: "Contradictions caught",
  superseded: "Changes of mind",
  setAside: "Your own lines set aside",
  closed: "Answers in a reply",
  changed: "Changes in a reply",
  hidden: "Contact details hidden",
};

export default function Accuracy() {
  const get = (label: string, split: string) => summary.rows.find((r) => r.label === label && r.split === split) as Row;
  const best = get("BriefReady now, with Sarvam", "test");
  const order = Object.keys(NAME).filter((l) => summary.rows.some((r) => r.label === l));
  const sarvam = summary.latency?.providers[0];
  return (
    <main className="mx-auto max-w-3xl px-5 pb-20 pt-10">
      <Link href="/" className="text-sm text-muted underline underline-offset-2 hover:text-ink">
        Back to BriefReady
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">How accurate is it?</h1>
      <p className="mt-3 text-[17px] text-muted">
        We wrote 50 client messages the way clients really write them (English, Hinglish, Hindi, chats, emails, replies) and marked the right answer for each by hand. 20 of them
        were set aside and never looked at while BriefReady was being built. These are the results on those 20.
      </p>

      <dl className="mt-8 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-white px-4 py-3">
          <dt className="text-sm text-muted">Checks right</dt>
          <dd className="text-2xl font-semibold tabular-nums">{best.overall}%</dd>
        </div>
        <div className="rounded-xl bg-white px-4 py-3">
          <dt className="text-sm text-muted">Points wrongly marked agreed</dt>
          <dd className="text-2xl font-semibold tabular-nums">{best.invented}</dd>
        </div>
        {sarvam?.medianMs && (
          <div className="rounded-xl bg-white px-4 py-3">
            <dt className="text-sm text-muted">Typical time to read a message</dt>
            <dd className="text-2xl font-semibold tabular-nums">{(sarvam.medianMs / 1000).toFixed(1)} s</dd>
          </div>
        )}
      </dl>

      <h2 className="mt-10 text-xl font-semibold">Compared</h2>
      <div className="mt-3 overflow-x-auto rounded-xl bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="px-4 py-3 font-semibold">Reviewed by</th>
              <th className="px-3 py-3 text-right font-semibold">Checks right</th>
              <th className="px-4 py-3 text-right font-semibold">Wrongly marked agreed</th>
            </tr>
          </thead>
          <tbody>
            {order.map((l) => {
              const r = get(l, "test");
              return (
                <tr key={l} className={`border-b border-mist last:border-0 ${l === "BriefReady now, with Sarvam" ? "font-semibold" : ""}`}>
                  <td className="px-4 py-2.5">{NAME[l]}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.overall}%</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.invented}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[15px] text-muted">
        An AI on its own often misses a &ldquo;no&rdquo; or a wish and marks it as agreed. BriefReady checks every point against the client&apos;s exact words, so that doesn&apos;t
        happen, and it still works when the AI is unavailable.
      </p>

      <h2 className="mt-10 text-xl font-semibold">By kind of point</h2>
      <ul className="mt-3 grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
        {Object.entries(best.byKind)
          .filter(([k]) => KIND[k])
          .map(([k, v]) => (
            <li key={k} className="flex justify-between border-b border-line py-1.5 text-sm">
              <span>{KIND[k]}</span>
              <span className="tabular-nums">
                {v.pct}% <span className="text-muted">of {v.n}</span>
              </span>
            </li>
          ))}
      </ul>

      <p className="mt-10 text-sm text-muted">
        Real messages can be messier than these 50. If BriefReady gets something wrong, every point can be corrected in one click, and your corrections are marked as yours.
      </p>
    </main>
  );
}
