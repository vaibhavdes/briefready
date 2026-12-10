import { describe, expect, it } from "vitest";
import { parseAiReply } from "./aiReply";
import { buildReview } from "./review";
import { extractByRules } from "./rules";
import { scanVague } from "./vague";

describe("reading the model's reply", () => {
  it("accepts JSON wrapped in a code fence with a sentence before it", () => {
    const raw = 'Here you go:\n```json\n{"projectType":"website","items":[],"questions":[]}\n```';
    expect(parseAiReply(raw)?.projectType).toBe("website");
  });

  it("keeps good items when one is malformed", () => {
    const raw = JSON.stringify({
      projectType: "website",
      items: [
        { status: "confirmed", slot: "features", category: "feature", text: "Menu page", quote: "menu" },
        { status: "confirmed", slot: "features" },
        { status: "definitely", slot: "nonsense", category: "x", text: "Odd fields", quote: "x" },
      ],
      questions: [{ slot: "budget", text: "What's your budget?" }, "not a question"],
    });
    const r = parseAiReply(raw)!;
    expect(r.items).toHaveLength(2);
    expect(r.items[1]).toMatchObject({ status: "unclear", slot: null, category: "other" });
    expect(r.questions).toEqual([{ slot: "budget", text: "What's your budget?", options: [] }]);
  });

  it("returns null for non-JSON", () => {
    expect(parseAiReply("Sorry, I can't help with that.")).toBeNull();
  });
});

describe("a realistic model answer for the café request", () => {
  const text = "Hi! Need a nice website for my café, simple one, should have menu and online orders. Before Diwali if possible. Budget around 15k.";
  const reply = parseAiReply(
    JSON.stringify({
      projectType: "website",
      items: [
        { status: "confirmed", slot: "deliverable", category: "deliverable", text: "Website for a café", quote: "website for my café" },
        { status: "confirmed", slot: "features", category: "feature", text: "Menu", quote: "menu" },
        { status: "confirmed", slot: "features", category: "feature", text: "Online ordering", quote: "online orders" },
        // The model "confirms" a soft deadline and invents a page count.
        { status: "confirmed", slot: "deadline", category: "date", text: "Launch before Diwali", quote: "Before Diwali" },
        { status: "confirmed", slot: "scope", category: "deliverable", text: "Five pages", quote: "5 pages" },
        { status: "confirmed", slot: "budget", category: "budget", text: "About ₹15,000", quote: "Budget around 15k" },
      ],
      questions: [{ slot: "content", text: "Will you send the menu items and photos, or should I arrange them?", options: ["I'll send them", "Please arrange"] }],
    }),
  )!;
  const r = buildReview({ text, projectType: "website", aiItems: reply.items, ruleItems: extractByRules(text), vague: scanVague(text), aiQuestions: reply.questions });

  it("throws out the invented page count", () => {
    expect(r.unverified.map((u) => u.quote)).toEqual(["5 pages"]);
    expect(r.slots.scope).toBe("unclear"); // "simple" is still there
  });
  it("overrules the model on the soft deadline", () => {
    expect(r.items.find((i) => i.slot === "deadline")?.status).toBe("unclear");
  });
  it("uses the model's wording for questions it wrote, templates for the rest", () => {
    expect(r.questions.find((q) => q.slot === "content")?.text).toMatch(/menu items and photos/);
    expect(r.questions.find((q) => q.slot === "goal")?.text).toBe("What's the main thing this should achieve for you?");
  });
  it("does not duplicate what both the model and the rules found", () => {
    expect(r.items.filter((i) => i.quote.toLowerCase() === "menu")).toHaveLength(1);
  });
});
