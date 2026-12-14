"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TBC, type Source } from "@/lib/brief";
import { decodeBriefLink, type BriefPayload } from "@/lib/briefLink";

const TAG: Record<Source, { text: string; cls: string }> = {
  client: { text: "Client said", cls: "bg-teal-soft text-teal-dark" },
  you: { text: "Added by the freelancer", cls: "bg-indigo-soft text-indigo" },
  tbc: { text: "Needs the client's answer", cls: "state-missing" },
};

export default function BriefView() {
  const [p, setP] = useState<BriefPayload | null | undefined>(undefined);

  useEffect(() => {
    const read = () => setP(decodeBriefLink(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (p === undefined) return null;
  if (p === null) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-2xl font-semibold">This link doesn&apos;t work</h1>
        <p className="mt-2 text-muted">It may have been cut off when it was copied. Ask for the brief link again.</p>
      </main>
    );
  }

  const open = p.f.filter(([, value]) => value === TBC).length;

  return (
    <main className="mx-auto max-w-2xl px-5 pb-20 pt-10 print:max-w-none print:px-0 print:pt-0">
      <p className="text-sm text-muted">
        Version {p.n}
        {open > 0 ? ` · ${open} ${open === 1 ? "point still needs" : "points still need"} the client's answer` : " · every point is settled"}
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

      <div className="mt-10 flex flex-wrap items-center gap-3 print:hidden">
        <button type="button" onClick={() => window.print()} className="rounded bg-teal px-4 py-2 text-white hover:bg-teal-dark">
          Print or save as PDF
        </button>
        <p className="text-sm text-muted">
          Made with{" "}
          <Link href="/" className="underline underline-offset-2 hover:text-ink">
            BriefReady
          </Link>
          . This brief lives only in the link; nothing is stored on a server.
        </p>
      </div>
    </main>
  );
}
