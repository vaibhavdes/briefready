"use client";

import { useEffect, useState } from "react";
import { briefToMarkdown, briefToText, buildBrief, TBC, type Edits, type Source } from "@/lib/brief";
import { briefCode, briefPayload, makeBriefLink } from "@/lib/briefLink";
import type { Final } from "@/lib/engine/finalise";
import { receiptLink, when, withInbox, type Inbox } from "@/lib/inbox";
import { useCopy } from "./useCopy";
import { Icon } from "./Icon";
import { shorten } from "@/lib/shortLink";

const TAG: Record<Source, { text: string; cls: string }> = {
  client: { text: "Client said", cls: "bg-teal-soft text-teal-dark" },
  you: { text: "You added", cls: "bg-indigo-soft text-indigo" },
  tbc: { text: TBC, cls: "state-missing" },
};

export type Agreed = { version: number; code: string; name?: string; at?: number; receipt?: string };

export default function Brief({
  review,
  version,
  edits,
  setEdits,
  agreed,
  inbox,
  getInbox,
}: {
  review: Final;
  version: number;
  edits: Edits;
  setEdits: (e: Edits) => void;
  agreed: Agreed | null;
  inbox?: Inbox | null;
  getInbox?: () => Promise<Inbox | null>;
}) {
  const brief = buildBrief(review, edits);
  const [code, setCode] = useState("");
  const codeKey = JSON.stringify(briefPayload(brief, version));
  useEffect(() => {
    let live = true;
    briefCode(JSON.parse(codeKey)).then((c) => live && setCode(c));
    return () => {
      live = false;
    };
  }, [codeKey]);
  const { copied, copy } = useCopy();
  const [newRow, setNewRow] = useState("");

  const setField = (key: string, value: string) => setEdits({ ...edits, fields: { ...edits.fields, [key]: value } });

  return (
    <div>
      {agreed && code && (
        <div role="status" className={`mb-5 rounded-xl px-4 py-3 text-sm ${agreed.code === code ? "bg-teal-soft text-teal-dark" : "bg-amber-soft text-amber-ink"}`}>
          {agreed.code === code
            ? `${agreed.name ?? "The client"} agreed to this brief${agreed.at ? ` on ${when(agreed.at)}` : ""}: version ${agreed.version}, check code ${agreed.code}.`
            : `${agreed.name ?? "The client"} agreed to version ${agreed.version} (code ${agreed.code}), but the brief has changed since. Share the new link so they can agree again.`}
          {agreed.receipt && inbox && (
            <>
              {" "}
              <a href={receiptLink(window.location.origin, agreed.receipt, inbox.key)} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                Receipt
              </a>
            </>
          )}
        </div>
      )}
      <p className="text-sm text-muted mb-5">
        Version {version}. Click any field to edit it.{inbox && " The client can agree to it from the read-only link, and you'll see it here."}
      </p>

      <input
        aria-label="Brief title"
        value={brief.title}
        onChange={(e) => setField("title", e.target.value)}
        className="w-full font-serif text-2xl bg-transparent border-b border-transparent hover:border-line focus:border-teal focus:outline-none pb-1 mb-4"
      />

      <dl className="divide-y divide-line border-y border-line">
        {brief.fields.map((f) => (
          <div key={f.key} className="py-3 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt className="font-medium pt-1.5">{f.label}</dt>
            <dd>
              <textarea
                aria-label={f.label}
                rows={1}
                value={f.value}
                onFocus={(e) => f.value === TBC && e.target.select()}
                onChange={(e) => setField(f.key, e.target.value)}
                className={`w-full resize-y field-sizing-content rounded border border-transparent bg-transparent px-1.5 py-1 hover:border-line focus:border-teal focus:bg-white focus:outline-none ${f.value === TBC ? "text-muted italic" : ""}`}
              />
              <div className="flex flex-wrap items-center gap-2 px-1.5 text-xs">
                {!(f.source === "tbc" && f.value === TBC) && (
                  <span className={`rounded-full px-2 py-0.5 font-medium ${TAG[f.source].cls}`}>{TAG[f.source].text}</span>
                )}
                {f.source === "client" && f.quotes.length > 0 && (
                  <span className="font-serif text-[14px] italic text-muted">{f.quotes.map((q) => `“${q}”`).join(", ")}</span>
                )}
                {f.pending.length > 0 && (
                  <span className="text-amber-ink">Still unclear: {f.pending.map((q) => `“${q}”`).join(", ")}</span>
                )}
              </div>
            </dd>
          </div>
        ))}
      </dl>

      <h3 className="font-serif text-xl mt-8">Deliverables checklist</h3>
      <p className="text-sm text-muted mb-3">Confirmed deliverables and features. Rename, remove or add your own.</p>
      <ul className="space-y-1.5">
        {brief.rows.length === 0 && <li className="text-muted italic text-sm">Nothing confirmed yet. {TBC}.</li>}
        {brief.rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2">
            <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-sm border border-ink/40" />
            <input
              aria-label="Checklist item"
              value={r.text}
              onChange={(e) => setEdits({ ...edits, renamed: { ...edits.renamed, [r.id]: e.target.value } })}
              className="flex-1 min-w-0 bg-transparent rounded border border-transparent px-1 hover:border-line focus:border-teal focus:outline-none"
            />
            <span className={`text-xs rounded-full px-2 py-0.5 ${TAG[r.source].cls}`}>{TAG[r.source].text}</span>
            <button
              type="button"
              aria-label={`Remove ${r.text}`}
              onClick={() => setEdits({ ...edits, removed: [...edits.removed, r.id] })}
              className="text-muted hover:text-ink px-1"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newRow.trim()) return;
          setEdits({ ...edits, added: [...edits.added, { id: `u${Date.now()}`, text: newRow.trim(), source: "you" }] });
          setNewRow("");
        }}
      >
        <input
          aria-label="New checklist item"
          placeholder="Add an item"
          value={newRow}
          onChange={(e) => setNewRow(e.target.value)}
          className="flex-1 rounded border border-line bg-white px-2 py-1.5 focus:border-teal focus:outline-none"
        />
        <button type="submit" className="rounded border border-line bg-white px-3 hover:border-ink">
          Add
        </button>
      </form>

      <div className="mt-8 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => copy("md", briefToMarkdown(brief, review, version))}
          className="inline-flex items-center gap-2 rounded bg-teal px-4 py-2 text-white hover:bg-teal-dark"
        >
          <Icon name={copied === "md" ? "check" : "copy"} />
          {copied === "md" ? "Copied" : "Copy as Markdown"}
        </button>
        <button type="button" onClick={() => copy("txt", briefToText(brief, version))} className="inline-flex items-center gap-2 rounded border border-line bg-white px-4 py-2 hover:border-ink">
          <Icon name={copied === "txt" ? "check" : "copy"} />
          {copied === "txt" ? "Copied" : "Copy as plain text"}
        </button>
        <button
          type="button"
          onClick={async () => copy("link", await shorten(withInbox(await makeBriefLink(window.location.origin, brief, version), inbox ?? (await getInbox?.()))))}
          className="inline-flex items-center gap-2 rounded border border-line bg-white px-4 py-2 hover:border-ink"
        >
          <Icon name={copied === "link" ? "check" : "link"} />
          {copied === "link" ? "Link copied" : "Copy a read-only link"}
        </button>
        <button
          type="button"
          onClick={async () => {
            // Opened before the link is ready, so pop-up blockers treat it as a click.
            const w = window.open("about:blank", "_blank");
            const link = await shorten(withInbox(await makeBriefLink(window.location.origin, brief, version), inbox ?? (await getInbox?.())));
            if (w) w.location.href = link;
            else window.location.href = link;
          }}
          className="inline-flex items-center gap-2 rounded border border-line bg-white px-4 py-2 hover:border-ink"
        >
          <Icon name="print" />
          Print or save as PDF
        </button>
        {(Object.keys(edits.fields).length > 0 || edits.removed.length > 0 || edits.added.length > 0 || Object.keys(edits.renamed).length > 0) && (
          <button
            type="button"
            onClick={() => setEdits({ fields: {}, removed: [], renamed: {}, added: [] })}
            className="px-2 text-sm text-muted underline underline-offset-2 hover:text-ink"
          >
            Undo my changes
          </button>
        )}
      </div>
    </div>
  );
}
