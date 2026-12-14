import { describe, expect, it } from "vitest";
import { reviewThread } from "./review";

const review = (...texts: string[]) => reviewThread({ messages: texts.map((text, i) => ({ role: i ? "reply" : "request", text })), projectType: null, ai: {} });
const live = (r: ReturnType<typeof review>) => r.points.filter((p) => !p.replacedBy);
const find = (r: ReturnType<typeof review>, quote: RegExp) => live(r).filter((p) => quote.test(p.quote));

describe("Hindi and Hinglish readings", () => {
  it("doesn't count what the client already has as work", () => {
    for (const t of ["मुझे एक online store चाहिए। हमारे पास logo पहले से है।", "Website chahiye. Logo pehle se hai.", "Website chahiye, logo already hai."]) {
      expect(find(review(t), /^logo$/i).filter((p) => p.slot === "deliverable"), t).toEqual([]);
    }
  });

  it("a logo they already have doesn't make it a logo job", () => {
    expect(review("Website for my bakery, budget 15k. Logo already hai.").projectType).toBe("website");
  });

  it("'हो तो अच्छा' makes a wish and stops at the Hindi full stop", () => {
    const r = review("मुझे एक online store चाहिए। Instagram से link हो तो अच्छा। मुझे यह January के अंत तक चाहिए।");
    expect(find(r, /^Instagram$/)[0].status).toBe("optional");
    expect(find(r, /January/)[0]).toMatchObject({ status: "confirmed", quote: "January के अंत तक" });
  });

  it("reads a part of a month as a date", () => {
    expect(find(review("Website Feb ke end tak chahiye."), /Feb/)[0]).toMatchObject({ slot: "deadline", quote: "Feb ke end tak" });
  });
});

describe("jokes", () => {
  it.each([
    ["Haan haan, sab 5k mein ho jayega 😂. Website chahiye, 5 pages.", /5k/],
    ["Need a logo, budget 5000. And I want it by tomorrow lol.", /by tomorrow/],
    ["Website by next week 🙄 just kidding, take a month.", /next week/],
  ])("%s", (text, quote) => {
    const p = find(review(text), quote)[0];
    expect(p.status).toBe("unclear");
    expect(p.reason).toMatch(/may not be meant seriously/);
  });

  it("a laugh doesn't undo what is being made", () => {
    expect(find(review("Need a website 😂 for my gym"), /website/)[0].status).toBe("confirmed");
  });
});

describe("two figures for one thing", () => {
  it("asks which budget is right when one message has two", () => {
    const r = review("Website for my bakery, budget 15k. Budget max 20k.");
    expect(find(r, /15k|20k/).map((p) => p.status)).toEqual(["unclear", "unclear"]);
  });

  it("one budget in two currencies is one budget", () => {
    const r = review("Budget is $1500 or ₹1.2 lakh, whichever you prefer. Need a Shopify store.");
    expect(find(r, /1500|lakh/).every((p) => p.status === "confirmed")).toBe(true);
  });

  it("in a chat, the client's later line is the newer word", () => {
    const r = review("[10/12, 10:01] Ravi: Need a website, budget 20k\n[10/12, 11:30] Ravi: budget 30k chalega");
    expect(find(r, /20k/)).toEqual([]);
    expect(find(r, /30k/)[0]).toMatchObject({ status: "confirmed", note: "changed in the chat" });
    expect(r.points.find((p) => /20k/.test(p.quote))?.replacedBy).toBeTruthy();
  });
});

describe("a yes or no to your own question in a chat", () => {
  it("'ok' agrees to what you asked", () => {
    const r = review("[10/12, 10:01] Ravi: Need a website for my clinic\n[10/12, 10:05] Me: Should I add online booking?\n[10/12, 10:06] Ravi: ok");
    const p = live(r).find((x) => x.note === "answer in chat")!;
    expect(p).toMatchObject({ status: "confirmed", quote: "ok" });
    expect(p.reason).toContain("Should I add online booking?");
  });

  it("'haan' and 'nahi' in Hinglish", () => {
    const r = review("Client: Website chahiye, 5 pages\nMe: Blog bhi chahiye?\nClient: haan\nMe: Payment gateway?\nClient: nahi");
    const answers = live(r).filter((x) => x.note === "answer in chat");
    expect(answers.map((x) => [x.status, x.quote])).toEqual([
      ["confirmed", "haan"],
      ["excluded", "nahi"],
    ]);
    expect(answers[1].text).toMatch(/payment gateway/i);
  });

  it("a long reply is read on its own, not as a yes", () => {
    const r = review("Client: Website chahiye\nMe: Blog bhi chahiye?\nClient: ok but first tell me the price for the whole thing including hosting and domain for two years");
    expect(live(r).filter((x) => x.note === "answer in chat")).toEqual([]);
  });
});

describe("answers that trade one thing for another", () => {
  const request = "Need an online store with payment, UPI, admin panel and 200 products by tomorrow, budget 10k";
  const answers = (...pairs: [string, string][]) => ["My answers (BriefReady)", ...pairs.flatMap(([q, a], i) => [`${i + 1}. ${q}`, `Answer: ${a}`])].join("\n");

  it("'Some features later' is not a deadline, and settles the time conflict", () => {
    const r = review(request, answers(['"by tomorrow" is very little time for online store. Can the date move, or should some features come later?', "Some features later"]));
    const p = live(r).find((x) => x.quote === "Some features later")!;
    expect(p).toMatchObject({ status: "unclear", slot: "features" });
    expect(find(r, /by tomorrow/)[0].status).toBe("confirmed");
    expect(r.conflicts.filter((c) => c.kind === "time")).toEqual([]);
  });

  it("'Budget can go up' replaces the budget with a figure to agree", () => {
    const r = review(request, answers(['"budget 10k" is low for online store. Can the budget go up, or should we cut the scope?', "Budget can go up"]));
    expect(find(r, /budget 10k/)).toEqual([]);
    expect(live(r).find((x) => x.quote === "Budget can go up")).toMatchObject({ status: "unclear", slot: "budget" });
  });

  it("a flexible date asks for a target; a firm one confirms it", () => {
    const soft = "Website before Diwali if possible";
    const flex = review(soft, answers(['You said "before Diwali". Is that a firm deadline?', "No, flexible"]));
    expect(live(flex).find((x) => x.slot === "deadline")).toMatchObject({ status: "unclear", quote: "No, flexible" });
    const firm = review(soft, answers(['You said "before Diwali". Is that a firm deadline?', "Yes, firm"]));
    expect(live(firm).find((x) => x.slot === "deadline")?.status).toBe("confirmed");
  });
});
