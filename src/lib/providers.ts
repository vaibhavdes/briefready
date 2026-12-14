// Shared by the settings dialog and the server. Every provider here speaks the
// OpenAI-style /chat/completions format, so one client covers them all.

export type ProviderId = "groq" | "gemini" | "sarvam" | "custom";

export type AiSettings = {
  provider: ProviderId;
  model: string;
  apiKey: string;
  baseUrl: string;
};

export const PROVIDERS: Record<ProviderId, { label: string; baseUrl: string; models: string[]; keyHint: string }> = {
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    // First one is the default. On the free tier it ran four reviews back to back without
    // a limit, at about 1,500 tokens each. qwen judges vague wording well but is capped at
    // 1,000 output tokens a minute, roughly one review. gpt-oss-20b is fastest but looser.
    models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    keyHint: "Free key from console.groq.com → API Keys",
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    models: ["gemini-2.5-flash", "gemini-2.5-flash-lite"],
    keyHint: "Free key from aistudio.google.com → Get API key",
  },
  sarvam: {
    label: "Sarvam AI",
    // v2 is Sarvam's OpenAI-compatible endpoint. Its models are trained for Indian languages.
    baseUrl: "https://api.sarvam.ai/v2",
    models: ["sarvam-105b"],
    keyHint: "Key from dashboard.sarvam.ai → API keys",
  },
  custom: {
    label: "Other (OpenAI-compatible)",
    baseUrl: "",
    models: [],
    keyHint: "Any service with an OpenAI-style /chat/completions endpoint, such as OpenRouter",
  },
};

export const DEFAULT_SETTINGS: AiSettings = {
  provider: "groq",
  model: PROVIDERS.groq.models[0],
  apiKey: "",
  baseUrl: PROVIDERS.groq.baseUrl,
};
