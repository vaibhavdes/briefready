import "server-only";
import { AiError, analyseWithAi } from "./ai";
import { detectProjectType } from "./checklists";
import { buildReview } from "./review";
import { extractByRules } from "./rules";
import { maskContacts } from "./text";
import type { Analysis, ProjectType } from "./types";
import { scanVague } from "./vague";

// fallbacks: other models to try, in order, when the first one is rate-limited.
// On Groq every model has its own per-minute limit, so this roughly triples capacity.
export type AiTarget = { baseUrl: string; apiKey: string; model: string; fallbacks?: string[] } | null;

const AI_MESSAGES: Record<AiError["kind"], string> = {
  auth: "Your API key was rejected, so this is the rules-only review. Check the key in AI settings.",
  rate: "The AI hit its rate limit, so this is the rules-only review. Try again in a minute, or add your own key in AI settings.",
  model: "The chosen model didn't respond properly, so this is the rules-only review. Try another model in AI settings.",
  network: "The AI service couldn't be reached, so this is the rules-only review.",
  format: "The AI's answer couldn't be read, so this is the rules-only review. Running it again usually works.",
};

export async function analyse(input: string, chosenType: ProjectType | null, ai: AiTarget): Promise<Analysis> {
  const { text, count } = maskContacts(input.trim());
  const vague = scanVague(text);
  const ruleItems = extractByRules(text);
  const detected = detectProjectType(text).type;

  let mode: Analysis["mode"] = "rules";
  let notice: string | undefined;
  let usedModel: string | undefined;
  let projectType: ProjectType = chosenType ?? detected;
  let aiItems: Parameters<typeof buildReview>[0]["aiItems"] = [];
  let aiQuestions: Parameters<typeof buildReview>[0]["aiQuestions"] = [];

  if (!ai) {
    notice = "No AI key is set up, so this is the rules-only review. It still catches vague words and missing decisions. Add a free key in AI settings for a fuller read.";
  } else {
    for (const model of [ai.model, ...(ai.fallbacks ?? [])]) {
      try {
        const r = await analyseWithAi({ text, projectType: chosenType, baseUrl: ai.baseUrl, apiKey: ai.apiKey, model });
        aiItems = r.items;
        aiQuestions = r.questions;
        // The keyword match wins when it found something; the model decides otherwise.
        if (!chosenType) projectType = detected !== "other" ? detected : r.projectType;
        mode = "ai";
        usedModel = model;
        notice = undefined;
        break;
      } catch (e) {
        notice = e instanceof AiError ? AI_MESSAGES[e.kind] : AI_MESSAGES.network;
        if (!(e instanceof AiError && e.kind === "rate")) break;
      }
    }
  }

  const review = buildReview({ text, projectType, aiItems, ruleItems, vague, aiQuestions });
  return { text, projectType, vague, ...review, mode, model: usedModel, notice, masked: count, aiQuestions: aiQuestions ?? [] };
}

// Requests go to an address the user typed, so refuse anything that points
// back into a private network.
export function safeBaseUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.startsWith("[")
    )
      return null;
    return u.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}
