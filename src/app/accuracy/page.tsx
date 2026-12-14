import type { Metadata } from "next";
import Link from "next/link";
import summary from "../../../eval/results/summary.json";

export const metadata: Metadata = {
  title: "How accurate is BriefReady?",
  description: "Scores on 50 labelled client messages, compared with the Round 2 engine and with the AI on its own.",
};

type Row = (typeof summary.rows)[number];

const KIND: Record<string, string> = {
  confirmed: "Confirmed points found",
  unclear: "Unclear points found",
  missing: "Missing decisions right",
  excluded: "Not wanted caught",
  optional: "Wishes caught",
  conflict: "Contradictions caught",
  superseded: "Self-corrections",
  setAside: "Non-client lines set aside",
  closed: "Reply answers settled",
  open: "Open after a reply, rightly",
  changed: "Changes of mind",
  hidden: "Contact details hidden",
};

export default function Accuracy() {
  const get = (label: string, split: string) => summary.rows.find((r) => r.label === label && r.split === split) as Row;
  const labels = [...new Set(summary.rows.map((r) => r.label))];
  const best = get("BriefReady now, with Sarvam", "test");
  const lat = summary.latency;
  return (
    <main className="mx-auto max-w-3xl px-5 pb-20 pt-10">
      <Link href="/" className="text-sm text-muted underline underline-offset-2 hover:text-ink">
        ← Back to BriefReady
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">How accurate is it?</h1>
      <p className="mt-3 text-[17px] text-muted">
        50 client-style messages (English, Hinglish, Hindi, chats, emails and replies), each labelled by hand with the right answer: what is confirmed, unclear, not wanted, a wish, a
        contradiction, and which decisions are missing. 30 were used while building. 20 were locked before the new engine was written, and the test refuses to run if they change.
      </p>

      <div className="mt-8 overflow-x-auto rounded-xl bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="px-4 py-3 font-semibold">Engine</th>
              <th className="px-3 py-3 text-right font-semibold">Locked 20</th>
              <th className="px-3 py-3 text-right font-semibold">Build 30</th>
              <th className="px-4 py-3 text-right font-semibold">Points it shouldn&apos;t have confirmed</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((l) => {
              const t = get(l, "test");
              const d = get(l, "dev");
              return (
                <tr key={l} className="border-b border-mist last:border-0">
                  <td className="px-4 py-2.5">{l}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{t.overall}%</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted">{d.overall}%</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{t.invented + d.invented}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        Percent of {best.checks} checks on the locked set ({get("BriefReady now, with Sarvam", "dev").checks} on the build set). Sarvam is sarvam-105b; Groq is openai/gpt-oss-120b. The AI
        answers were recorded once and are replayed, so anyone gets the same numbers. Scored {new Date(summary.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.
      </p>

      {lat && (
        <>
          <h2 className="mt-10 text-xl font-semibold">Speed</h2>
          <p className="mt-2 text-[15px] text-muted">
            The first message of all {lat.requests} cases sent to each AI, about one request every two seconds. That&apos;s why Sarvam is tried first and Groq is the fallback.
          </p>
          <ul className="mt-3 space-y-1.5">
            {lat.providers.map((p) => (
              <li key={p.label} className="flex justify-between border-b border-line py-1.5 text-sm">
                <span>{p.label}</span>
                <span className="tabular-nums">
                  half under {((p.medianMs ?? 0) / 1000).toFixed(1)} s · 9 in 10 under {((p.p90Ms ?? 0) / 1000).toFixed(1)} s · {p.ok} of {lat.requests} answered
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-10 text-xl font-semibold">By kind, locked set, with Sarvam</h2>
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
        <li className="flex justify-between border-b border-line py-1.5 text-sm">
          <span>Unclear marks that were right</span>
          <span className="tabular-nums">{best.unclearPrecision}%</span>
        </li>
      </ul>

      <h2 className="mt-10 text-xl font-semibold">What this does and doesn&apos;t show</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px]">
        <li>Either AI on its own misses many &ldquo;no&rdquo;s and wishes and confirms things the client said they didn&apos;t want. The rules around it are what make the difference.</li>
        <li>Without any AI, BriefReady scores almost the same, so it still works when the AI is down or busy.</li>
        <li>
          The messages were written by us, in the style of real requests. Real clients will be messier.
        </li>
        <li>Three bugs in how AI answers are combined were fixed after we looked at locked-set results. The fixes are general, but the locked score with AI may flatter us a little.</li>
      </ul>
      <p className="mt-6 text-sm text-muted">
        Run it yourself: <code className="rounded bg-white px-1.5 py-0.5">npm run eval:all</code>. The cases are in <code className="rounded bg-white px-1.5 py-0.5">eval/cases</code>.
      </p>
    </main>
  );
}
