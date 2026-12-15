import { describe, expect, it } from "vitest";
import dev from "../../../eval/cases/dev.json";
import test from "../../../eval/cases/test.json";
import { buildBrief, NO_EDITS } from "../brief";
import { EXAMPLES } from "../examples";
import { finalise } from "./finalise";
import { reviewThread } from "./review";
import type { Message } from "./types";

const NOW = new Date("2026-12-14T10:00:00+05:30");
type PT = Parameters<typeof reviewThread>[0]["projectType"];
const one = (text: string, projectType: PT = "website") => reviewThread({ messages: [{ role: "request", text }], projectType, now: NOW });
const active = (r: ReturnType<typeof reviewThread>) => r.points.filter((p) => !p.replacedBy);
const statusOf = (r: ReturnType<typeof reviewThread>, words: string) =>
  active(r)
    .filter((p) => p.quote.toLowerCase().includes(words.toLowerCase()))
    .map((p) => p.status);
const has = (r: ReturnType<typeof reviewThread>, words: string, status: string) => statusOf(r, words).includes(status as never);

describe("'not wanted'", () => {
  it.each([
    ["We don’t need a blog.", "blog"],
    ["We don't need a blog.", "blog"],
    ["No need for online payments.", "payments"],
    ["Website without login.", "login"],
    ["Admin panel mat banao.", "Admin panel"],
    ["Payment gateway is a must but no COD.", "COD"],
    ["Blog ki zarurat nahi.", "Blog"],
    ["Newsletter nahi chahiye.", "Newsletter"],
  ])("%s", (t, thing) => {
    expect(has(one(t), thing, "excluded")).toBe(true);
  });

  it("keeps the wanted thing in the same sentence", () => {
    const r = one("Payment gateway is a must but no COD.");
    expect(statusOf(r, "Payment gateway")).toEqual(["confirmed"]);
  });

  it.each(["No problem if it takes 2 weeks.", "We can't wait to launch! Need 5 pages.", "Not only a website but also an app."])(
    "a 'no' that isn't a refusal: %s",
    (t) => {
      expect(active(one(t)).some((p) => p.status === "excluded")).toBe(false);
    },
  );

  it("one 'no' is one point, even when the AI files it twice", () => {
    const r = reviewThread({
      messages: [{ role: "request", text: "Need a gym website. Blog nahi chahiye." }],
      projectType: "website",
      now: NOW,
      ai: {
        0: [
          { status: "excluded", slot: "content", category: "constraint", text: "No blog", quote: "Blog nahi chahiye" },
        ],
      },
    });
    expect(active(r).filter((p) => p.status === "excluded")).toHaveLength(1);
  });

  it("a 'no' goes into Not included, never into the features", () => {
    const f = finalise(one("Looking for a 4 page site with an enquiry form. Blog nahi chahiye, and no online payments please."));
    const b = buildBrief(f, NO_EDITS);
    const features = b.fields.find((x) => x.key === "features")!.value.toLowerCase();
    const out = b.fields.find((x) => x.key === "outOfScope")!.value.toLowerCase();
    expect(features).not.toMatch(/blog|payment/);
    expect(out).toMatch(/blog/);
    expect(out).toMatch(/payment/);
  });
});

describe("wishes and doubts", () => {
  it.each([
    ["Online payment bhi ho to accha.", "payment"],
    ["Need a landing page and maybe a dashboard later.", "dashboard"],
    ["A chat button would be nice to have.", "chat button"],
    ["Add a blog if possible.", "blog"],
  ])("%s → maybe later", (t, thing) => {
    expect(has(one(t), thing, "optional")).toBe(true);
  });

  it.each([
    ["I am not sure about payments.", "payments"],
    ["Budget TBD.", "Budget"],
    ["Hosting? Not decided yet.", "Hosting"],
    ["Should we add a blog?", "blog"],
    ["Pages kitne honge pata nahi.", "Pages"],
  ])("%s → not decided", (t, thing) => {
    expect(has(one(t), thing, "unclear")).toBe(true);
  });

  it("handing the choice back stays open", () => {
    const r = one("Colours whatever you think is best.");
    expect(active(r).some((p) => p.status === "unclear")).toBe(true);
    expect(active(r).some((p) => p.slot === "style" && p.status === "confirmed")).toBe(false);
  });
});

describe("vague words", () => {
  it.each([
    ["Need it ASAP.", "ASAP"],
    ["Budget flexible.", "flexible"],
    ["Accha sa design chahiye.", "Accha sa"],
    ["Website like Zomato.", "Zomato"],
    ["Make it modern and premium.", "modern"],
    ["Thoda jaldi chahiye.", "jaldi"],
  ])("%s", (t, word) => {
    expect(has(one(t), word, "unclear")).toBe(true);
  });

  it("'simple' is vague but the website itself is still agreed", () => {
    const r = one("Ek simple website chahiye, 3-4 pages.");
    expect(statusOf(r, "simple")).toEqual(["unclear"]);
    expect(has(r, "website", "confirmed")).toBe(true);
  });
});

describe("amounts, dates and sizes", () => {
  it.each([
    ["Budget 1.5 lakh.", "1.5 lakh"],
    ["Budget ₹20,000.", "₹20,000"],
    ["Rs. 25000 max.", "25000"],
    ["20 hazaar tak chalega.", "20 hazaar"],
    ["around 2 lakh", "2 lakh"],
    ["budget 20-25k", "20-25k"],
    ["$500 budget", "$500"],
  ])("money: %s", (t, q) => {
    const r = one(t);
    expect(active(r).some((p) => p.slot === "budget" && p.quote.includes(q))).toBe(true);
  });

  it.each(["Launch in 2026.", "Need 12 pages.", "500 products to list.", "10,000 followers on Instagram."])("not money: %s", (t) => {
    expect(active(one(t)).some((p) => p.slot === "budget")).toBe(false);
  });

  it.each([
    ["Need by 20th January.", "20th January"],
    ["Diwali se pehle chahiye.", "Diwali se pehle"],
    ["Kal tak chahiye.", "Kal tak"],
    ["Within 2 weeks please.", "2 weeks"],
    ["दिवाली से पहले चाहिए।", "दिवाली से पहले"],
  ])("date: %s", (t, q) => {
    expect(active(one(t)).some((p) => p.slot === "deadline" && p.quote.includes(q))).toBe(true);
  });

  it.each(["One page for now.", "I will reply soon.", "Call me on Monday about it."])("not a project deadline: %s", (t) => {
    expect(active(one(t)).some((p) => p.slot === "deadline" && p.status === "confirmed")).toBe(false);
  });

  it.each(["5 pages", "five to six pages", "3-4 pages", "5 पेज"])("size: %s", (t) => {
    expect(active(one(`Need ${t}.`)).some((p) => p.slot === "scope")).toBe(true);
  });

  it("'six pages' is a size, not a feature", () => {
    expect(active(one("five to six pages")).filter((p) => p.slot === "features")).toEqual([]);
  });
});

describe("what the client already has", () => {
  it("'we already have a logo' is not work to do", () => {
    const r = one("We already have a domain and logo. Need a website.");
    expect(active(r).filter((p) => p.slot === "deliverable").map((p) => p.quote)).toEqual(["website"]);
  });

  it("'we will provide the content' is the client's job", () => {
    expect(active(one("Content we will provide.")).some((p) => p.slot === "content" && p.status === "confirmed")).toBe(true);
  });
});

describe("contradictions", () => {
  it("says 3 pages, names 5", () => {
    expect(one("Need a 3 page site: Home, About, Contact, Services and Gallery pages.").conflicts.map((c) => c.kind)).toContain("count");
  });

  it("a big store in a week for 15k", () => {
    const kinds = one("Need an e-commerce site with 500 products, Razorpay, and delivery tracking. 1 week. 15k.", "store").conflicts.map((c) => c.kind);
    expect(kinds).toEqual(expect.arrayContaining(["time", "budget"]));
  });

  it("cheap but premium", () => {
    expect(one("Cheap but premium look.").conflicts.map((c) => c.kind)).toContain("pair");
  });

  it("each side of a conflict quotes the message", () => {
    const r = one("Need a simple one page site with login, payments and an admin dashboard. Cheap but premium look. Done by tomorrow.");
    for (const c of r.conflicts) {
      for (const s of [c.a, c.b]) expect(r.messages[s.m].text.slice(s.start, s.end)).toBe(s.quote);
    }
  });

  it("a plain request has none", () => {
    expect(one("Need a 5 page website for my clinic, budget 40k, by 15 March.").conflicts).toEqual([]);
  });
});

describe("the client's reply", () => {
  const thread = (request: string, reply: string, type: PT = "website") =>
    reviewThread({
      messages: [
        { role: "request", text: request },
        { role: "reply", text: reply },
      ],
      projectType: type,
      now: NOW,
    });

  it("an answer settles what was missing, quoting the reply", () => {
    const r = thread("Need a website for my cafe.", "Budget 25k. 5 pages.");
    const budget = active(r).find((p) => p.slot === "budget")!;
    expect(budget.status).toBe("confirmed");
    expect(budget.m).toBe(1);
  });

  it("a changed number shows both quotes", () => {
    const r = thread("Need a 5 page website, budget 20k.", "Actually make it 8 pages.");
    const scope = active(r).filter((p) => p.slot === "scope");
    expect(scope.map((p) => p.quote)).toContain("8 pages");
    expect(r.points.find((p) => p.quote === "5 page")?.replacedBy).toBeTruthy();
  });

  it("a vague answer never confirms", () => {
    const r = thread("Need a website. Colours?", "Whatever you think is best.");
    expect(active(r).some((p) => p.m === 1 && p.status === "confirmed")).toBe(false);
  });

  it("Hinglish vague answer stays open too", () => {
    const r = thread("Logo chahiye.", "Aap dekh lo, jo aapko theek lage.", "branding");
    expect(active(r).some((p) => p.m === 1 && p.status === "confirmed")).toBe(false);
  });

  it("saying the same thing again changes nothing", () => {
    const r = thread("Need a 5 page website.", "Yes, 5 pages.");
    expect(r.conflicts).toEqual([]);
  });
});

// Checks that must hold for every message we have: the 50 eval messages and the examples.
const ALL: { id: string; type: PT; messages: Pick<Message, "role" | "text">[] }[] = [
  ...[...dev, ...test].map((c) => ({
    id: c.id,
    type: (c.type ?? null) as PT,
    messages: c.messages.map((m) => ({ role: m.role as Message["role"], text: m.text })),
  })),
  ...EXAMPLES.map((e, i) => ({ id: `example ${i + 1}`, type: null as PT, messages: [{ role: "request" as const, text: e.text }] })),
];

describe.each(ALL)("always true: $id", ({ type, messages }) => {
  const r = reviewThread({ messages, projectType: type, now: NOW });
  const f = finalise(r);
  const brief = buildBrief(f, NO_EDITS);

  it("every point quotes the message exactly", () => {
    for (const p of r.points) expect(r.messages[p.m].text.slice(p.start, p.end)).toBe(p.quote);
  });

  it("nothing agreed comes from someone else's line or an instruction", () => {
    for (const p of active(r).filter((x) => x.status === "confirmed")) {
      expect(r.setAside.some((a) => a.m === p.m && p.start >= a.start && p.end <= a.end)).toBe(false);
    }
  });

  it("every number in the brief was written by the client", () => {
    const said = r.messages.map((m) => m.text).join(" ").replace(/,/g, "");
    for (const fl of brief.fields.filter((x) => x.source === "client")) {
      for (const q of fl.quotes) for (const n of q.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? []) expect(said).toContain(n);
    }
  });

  it("a 'no' never appears as a feature", () => {
    const out = active(r).filter((p) => p.status === "excluded");
    const rows = brief.rows.map((x) => x.quote);
    for (const p of out) expect(rows).not.toContain(p.quote);
  });

  it("questions are short and unique", () => {
    const texts = f.questions.map((q) => q.text);
    expect(new Set(texts).size).toBe(texts.length);
    for (const t of texts) expect(t.length).toBeLessThan(220);
  });
});
