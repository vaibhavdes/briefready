import { describe, expect, it } from "vitest";
import { detectProjectType } from "./checklists";
import { EXAMPLES } from "./examples";
import { buildReview, readiness } from "./review";
import { extractByRules } from "./rules";
import { locateQuote, maskContacts } from "./text";
import { scanVague } from "./vague";

function rulesOnly(text: string) {
  const { type } = detectProjectType(text);
  return { type, ...buildReview({ text, projectType: type, aiItems: [], ruleItems: extractByRules(text), vague: scanVague(text) }) };
}

describe("quote check", () => {
  it("finds quotes despite spacing, case and curly quotes", () => {
    const src = "We’d like a   Modern website";
    expect(locateQuote(src, "we'd like a modern website")).toEqual({ start: 0, end: src.length });
  });
  it("rejects quotes that aren't in the text", () => {
    expect(locateQuote("Build a modern website quickly", "a 5-page website")).toBeNull();
  });
});

describe("masking", () => {
  it("hides phone numbers and emails but not prices", () => {
    const m = maskContacts("Call 98765 43210 or mail a.b@x.com. Budget 15000.");
    expect(m.text).toBe("Call [phone hidden] or mail [email hidden]. Budget 15000.");
    expect(m.count).toBe(2);
  });
});

describe("the organisers' example", () => {
  const r = rulesOnly("Build a modern website quickly");
  it("confirms only the website", () => {
    expect(r.type).toBe("website");
    expect(r.items.filter((i) => i.status === "confirmed").map((i) => i.quote)).toEqual(["website"]);
  });
  it("flags modern and quickly", () => {
    expect(r.items.filter((i) => i.status === "unclear").map((i) => i.quote)).toEqual(["modern", "quickly"]);
  });
  it("counts one settled decision", () => {
    expect(readiness(r.type, r.slots).settled).toBe(1);
    expect(r.slots.deadline).toBe("unclear");
    expect(r.slots.budget).toBe("missing");
  });
});

describe("café example", () => {
  const r = rulesOnly(EXAMPLES[1].text);
  it("treats 'before Diwali if possible' as a soft deadline", () => {
    const d = r.items.find((i) => i.slot === "deadline")!;
    expect(d.status).toBe("unclear");
    expect(d.reason).toContain("if possible");
  });
  it("confirms menu, online orders and the budget", () => {
    const confirmed = r.items.filter((i) => i.status === "confirmed").map((i) => i.quote.toLowerCase());
    expect(confirmed).toEqual(expect.arrayContaining(["menu", "online orders", "budget around 15k"]));
  });
});

describe("AI drafts", () => {
  it("drops an invented quote and keeps it out of Confirmed", () => {
    const text = "Build a modern website quickly";
    const r = buildReview({
      text,
      projectType: "website",
      aiItems: [{ status: "confirmed", slot: "scope", category: "deliverable", text: "Five pages", quote: "a 5-page website" }],
      ruleItems: extractByRules(text),
      vague: scanVague(text),
    });
    expect(r.unverified).toHaveLength(1);
    expect(r.slots.scope).toBe("missing");
  });
  it("downgrades a 'confirmed' point that leans on a vague word", () => {
    const text = "I want a modern design for the site";
    const r = buildReview({
      text,
      projectType: "website",
      aiItems: [{ status: "confirmed", slot: "style", category: "style", text: "Modern design", quote: "modern design" }],
      ruleItems: [],
      vague: scanVague(text),
    });
    expect(r.items[0].status).toBe("unclear");
  });
  // From a real gpt-oss-20b reply: filed under look and feel, while "simple" is a size word.
  it("downgrades a point whose summary repeats the vague word, whatever its slot", () => {
    const text = EXAMPLES[1].text;
    const r = buildReview({
      text,
      projectType: "website",
      aiItems: [{ status: "confirmed", slot: "style", category: "style", text: "Simple design", quote: "simple one" }],
      ruleItems: [],
      vague: scanVague(text),
    });
    expect(r.items.find((i) => i.source === "ai")?.status).toBe("unclear");
  });
  it("downgrades 'Zomato-like app' even when filed as the goal", () => {
    const text = EXAMPLES[2].text;
    const r = buildReview({
      text,
      projectType: "app",
      aiItems: [{ status: "confirmed", slot: "goal", category: "other", text: "Create Zomato-like app for tiffin service", quote: "want an app like Zomato" }],
      ruleItems: [],
      vague: scanVague(text),
    });
    expect(r.items.find((i) => i.source === "ai")?.status).toBe("unclear");
  });
  it("ignores items with no quote instead of listing them as left out", () => {
    const text = "Need a website for my café. Budget around 15k.";
    const r = buildReview({
      text,
      projectType: "website",
      aiItems: [{ status: "unclear", slot: "content", category: "other", text: "Who provides content", quote: "" }],
      ruleItems: [],
      vague: scanVague(text),
    });
    expect(r.unverified).toHaveLength(0);
    expect(r.slots.content).toBe("missing");
  });
  // Taken from a real gpt-oss-120b reply: it called all three of these confirmed.
  it("catches 'like Zomato' and 'iOS maybe later' when the model doesn't", () => {
    const text = EXAMPLES[2].text;
    const r = buildReview({
      text,
      projectType: "app",
      aiItems: [
        { status: "confirmed", slot: "deliverable", category: "deliverable", text: "Mobile app for ordering meals", quote: "app like Zomato" },
        { status: "confirmed", slot: "platform", category: "constraint", text: "Android first, iOS later", quote: "Android first, iOS maybe later" },
        { status: "confirmed", slot: "deadline", category: "date", text: "Delivery in 1 month", quote: "Need it in 1 month" },
      ],
      ruleItems: extractByRules(text),
      vague: scanVague(text),
    });
    const status = (quote: string) => r.items.find((i) => i.source === "ai" && i.quote === quote)?.status;
    // "An app" is settled; "like Zomato" is pulled out as its own unclear point.
    expect(status("app like Zomato")).toBe("confirmed");
    expect(r.items.find((i) => i.quote === "like Zomato")?.status).toBe("unclear");
    expect(status("Android first, iOS maybe later")).toBe("unclear");
    expect(status("Need it in 1 month")).toBe("confirmed");
  });
});

describe("all examples", () => {
  it.each(EXAMPLES.map((e) => [e.label, e.text]))("%s produces questions and no crash", (_, text) => {
    const r = rulesOnly(maskContacts(text).text);
    expect(r.questions.length).toBeGreaterThan(2);
    for (const i of r.items) expect(maskContacts(text).text.slice(i.start, i.end)).toBe(i.quote);
  });
});
