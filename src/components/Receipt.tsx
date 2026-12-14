"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { unseal, when } from "@/lib/inbox";

type Data = { version: number; code: string; at: number; name: string; title: string };

// Shows who agreed to which version of a brief, and when by the server's clock.
// The name and title are encrypted; the key is in the link after "#".
export default function Receipt() {
  const [[id, key]] = useState(() => window.location.hash.slice(1).split("."));
  const [r, setR] = useState<Data | null | undefined>(() => (/^[\w-]{22}$/.test(id ?? "") ? undefined : null));

  useEffect(() => {
    if (!/^[\w-]{22}$/.test(id ?? "")) return;
    fetch(`/api/receipt/${id}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(async (x: { version: number; code: string; at: number; d: string }) => {
        const who = x.d && key ? await unseal<{ name: string; title: string }>(key, x.d).catch(() => null) : null;
        setR({ version: x.version, code: x.code, at: x.at, name: who?.name ?? "", title: who?.title ?? "" });
      })
      .catch(() => setR(null));
  }, [id, key]);

  if (r === undefined) return <main className="mx-auto max-w-xl px-5 pt-16 text-muted">Opening the receipt…</main>;
  if (r === null) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-2xl font-semibold">No receipt here</h1>
        <p className="mt-2 text-muted">The link may be cut off, or the receipt is more than a year old.</p>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-xl px-5 pb-20 pt-12">
      <p className="text-sm text-muted">Sign-off receipt</p>
      <h1 className="mt-1 font-serif text-3xl leading-tight">{r.title || "A project brief"}</h1>
      <dl className="mt-6 divide-y divide-line border-y border-line">
        {(
          [
            ["Agreed by", r.name || "(name hidden: open the full receipt link)"],
            ["Version", String(r.version)],
            ["Check code", r.code],
            ["When", when(r.at)],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[8rem_1fr] gap-4 py-3">
            <dt className="font-medium">{k}</dt>
            <dd className={k === "Check code" ? "font-mono" : ""}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-sm text-muted">
        The time was recorded by BriefReady&apos;s server when the client pressed &ldquo;I agree&rdquo;. The check code is worked out from every word of that version of the brief: open the brief link,
        and if its check code is {r.code}, it is exactly what was agreed. Any change gives a different code.
      </p>
      <p className="mt-4 text-sm text-muted">
        This records agreement to a brief. It is not a contract or a legal e-signature.
      </p>
      <div className="mt-6 flex gap-3 print:hidden">
        <button type="button" onClick={() => window.print()} className="rounded border border-line bg-white px-4 py-2 hover:border-ink">
          Print or save as PDF
        </button>
        <Link href="/" className="self-center text-sm text-muted underline underline-offset-2 hover:text-ink">
          BriefReady
        </Link>
      </div>
    </main>
  );
}
