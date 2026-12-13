"use client";

import { useEffect, useRef, useState } from "react";
import { DEFAULT_SETTINGS, PROVIDERS, type AiSettings, type ProviderId } from "@/lib/providers";

export default function Settings({
  onClose,
  settings,
  onSave,
  sharedKey,
}: {
  onClose: () => void;
  settings: AiSettings;
  onSave: (s: AiSettings) => void;
  sharedKey: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(settings);
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<string[] | null>(null);
  const [status, setStatus] = useState<string>("");

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  const preset = PROVIDERS[draft.provider];
  const options = Array.from(new Set([...(models ?? preset.models), draft.model].filter(Boolean)));

  function pickProvider(p: ProviderId) {
    setModels(null);
    setStatus("");
    setDraft({ ...draft, provider: p, baseUrl: PROVIDERS[p].baseUrl, model: PROVIDERS[p].models[0] ?? "" });
  }

  async function loadModels() {
    setStatus("Checking…");
    const res = await fetch("/api/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: draft.provider, baseUrl: draft.baseUrl, apiKey: draft.apiKey }),
    });
    const data = await res.json();
    if (data.models?.length) {
      setModels(data.models);
      setStatus(`Key works. ${data.models.length} models available.`);
      if (!data.models.includes(draft.model)) setDraft((d) => ({ ...d, model: data.models[0] }));
    } else {
      setStatus(data.error ?? "No models found.");
    }
  }

  const usingShared = draft.provider !== "custom" && !draft.apiKey && sharedKey;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg bg-white p-0 text-ink shadow-xl"
    >
      <form
        method="dialog"
        className="p-6 space-y-5"
        onSubmit={() => {
          onSave(draft);
        }}
      >
        <div>
          <h2 className="font-serif text-2xl">AI settings</h2>
          <p className="text-sm text-muted mt-1">
            The AI reads the message; BriefReady&apos;s own checks decide what counts as confirmed. Without a key you still get the rules-only review.
          </p>
        </div>

        <label className="block">
          <span className="text-sm font-medium">Provider</span>
          <select
            value={draft.provider}
            onChange={(e) => pickProvider(e.target.value as ProviderId)}
            className="mt-1 w-full rounded border border-line bg-white px-2 py-2"
          >
            {(Object.keys(PROVIDERS) as ProviderId[]).map((p) => (
              <option key={p} value={p}>
                {PROVIDERS[p].label}
              </option>
            ))}
          </select>
        </label>

        {draft.provider === "custom" && (
          <label className="block">
            <span className="text-sm font-medium">Base URL</span>
            <input
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="https://api.example.com/v1"
              className="mt-1 w-full rounded border border-line px-2 py-2"
            />
            <span className="text-xs text-muted">The part before /chat/completions.</span>
          </label>
        )}

        <label className="block">
          <span className="text-sm font-medium">API key</span>
          <div className="mt-1 flex gap-2">
            <input
              type={showKey ? "text" : "password"}
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value.trim() })}
              placeholder={draft.provider !== "custom" && sharedKey ? "Optional: leave empty to use the shared key" : "Paste your key"}
              autoComplete="off"
              spellCheck={false}
              className="flex-1 min-w-0 rounded border border-line px-2 py-2 font-[inherit]"
            />
            <button type="button" onClick={() => setShowKey(!showKey)} className="rounded border border-line px-3 text-sm">
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
          <span className="text-xs text-muted">{preset.keyHint}</span>
        </label>

        <div>
          <label className="block">
            <span className="text-sm font-medium">Model</span>
            <select
              value={options.includes(draft.model) ? draft.model : ""}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              className="mt-1 w-full rounded border border-line bg-white px-2 py-2"
            >
              {options.length === 0 && <option value="">Type a model name below</option>}
              {options.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-2 flex items-center gap-2">
            <input
              aria-label="Model name"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value.trim() })}
              placeholder="or type a model name"
              className="flex-1 min-w-0 rounded border border-line px-2 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={loadModels}
              disabled={!draft.apiKey && !usingShared}
              className="rounded border border-line px-3 py-1.5 text-sm disabled:opacity-50"
            >
              Test key and list models
            </button>
          </div>
          {status && (
            <p role="status" className="mt-1 text-sm text-muted">
              {status}
            </p>
          )}
        </div>

        <p className="text-xs text-muted border-t border-line pt-4">
          Your key is saved only in this browser. For each review it goes through this app&apos;s server to {preset.label === "Other (OpenAI-compatible)" ? "the provider" : preset.label} and isn&apos;t
          stored or logged. Free tiers may use what you send to improve their models, so phone numbers and emails are hidden before anything is sent.
        </p>

        <div className="flex flex-wrap justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onSave({ ...DEFAULT_SETTINGS });
              onClose();
            }}
            className="text-sm text-muted underline underline-offset-2"
          >
            Reset and forget key
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded border border-line px-4 py-2">
              Cancel
            </button>
            <button type="submit" className="rounded bg-teal px-4 py-2 text-white hover:bg-teal-dark">
              Save
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
