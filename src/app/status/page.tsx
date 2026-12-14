import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { storeReady } from "@/lib/server/store";
import { statusReport, type State } from "@/lib/server/status";

export const metadata: Metadata = { title: "BriefReady status", description: "Whether each part of BriefReady is working right now." };

const LOOK: Record<State, { label: string; dot: string }> = {
  ok: { label: "Working", dot: "bg-teal" },
  slow: { label: "Slow", dot: "bg-amber" },
  down: { label: "Not working", dot: "bg-red-600" },
  off: { label: "Not set up", dot: "bg-line" },
};

const ago = (at: number | null) => {
  if (!at) return "never";
  const m = Math.round((Date.now() - at) / 60_000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const secs = (ms: number | null) => (ms === null ? "–" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

export default function StatusPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-3xl px-5 pt-12 text-muted">Checking each part…</main>}>
      <Report />
    </Suspense>
  );
}

async function Report() {
  await connection();
  const { at, parts } = await statusReport();
  const core = parts.filter((p) => p.part === "review" || p.part === "sarvam" || p.part === "groq");
  const aiDown = core.filter((p) => p.part !== "review").every((p) => p.state === "down" || p.state === "off");
  const headline =
    parts.find((p) => p.part === "review")?.state === "down"
      ? "Reviews are failing right now"
      : aiDown
        ? "Reviews work, but without AI right now"
        : parts.some((p) => p.state === "down" && p.part !== "browser")
          ? "Reviews work; one part is having trouble"
          : parts.some((p) => p.state === "slow")
            ? "Everything works; some parts are slow"
            : "Everything is working";

  return (
    <main className="mx-auto max-w-3xl px-5 pb-20 pt-12">
      <p className="text-sm text-muted">
        <Link href="/" className="underline underline-offset-2 hover:text-ink">
          BriefReady
        </Link>{" "}
        status, checked {new Date(at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })} IST
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">{headline}</h1>
      <p className="mt-2 max-w-[62ch] text-muted">
        When every AI is down, reviews still run on rules: every quote, vague word and missing decision is still checked. Numbers below are from real reviews in the last 24 hours; no message text is kept.
      </p>

      <ul className="mt-8 divide-y divide-line rounded-2xl bg-white">
        {parts.map((p) => (
          <li key={p.part} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_auto]">
            <div>
              <p className="flex items-center gap-2 font-semibold">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${LOOK[p.state].dot}`} />
                {p.name}
                <span className="rounded-full bg-mist px-2 py-0.5 text-xs font-medium text-muted">{LOOK[p.state].label}</span>
              </p>
              <p className="text-sm text-muted">{p.what}</p>
              <p className="mt-1 text-sm">{p.check}</p>
              {p.lastFail && p.part !== "browser" && (
                <p className="mt-1 text-xs text-muted">
                  Last problem {ago(p.lastFail.at)}: {p.lastFail.note || "failed"}
                </p>
              )}
            </div>
            <dl className="grid grid-cols-3 gap-x-5 text-sm sm:text-right">
              {p.part === "browser" ? (
                <div className="col-span-3">
                  <dt className="text-xs text-muted">Errors, 24 h</dt>
                  <dd className="font-medium">{p.calls}</dd>
                </div>
              ) : (
                <>
                  <div>
                    <dt className="text-xs text-muted">Calls, 24 h</dt>
                    <dd className="font-medium">{p.calls}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Worked</dt>
                    <dd className="font-medium">{p.okRate === null ? "–" : `${Math.round(p.okRate * 100)}%`}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Typical / slowest</dt>
                    <dd className="font-medium">
                      {secs(p.p50)} / {secs(p.p95)}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        The AI checks run at most every 5 to 10 minutes. Refresh the page to check again.
        {!storeReady() && " Without the store, the numbers cover only the server that answered this page."}
      </p>
    </main>
  );
}
