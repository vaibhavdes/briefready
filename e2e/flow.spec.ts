import { expect, type Page, test } from "@playwright/test";

// The share sheet can't be driven in a test, so the pages fall back to copying.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true });
  });
});

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

async function reviewExample(page: Page) {
  await page.goto("/");
  // Clicking an example reviews it straight away.
  // The example list drifts on wide screens and stops under the pointer, as for a person.
  await page.locator(".drift-box").hover();
  await page.getByRole("button", { name: /Hinglish, on WhatsApp/ }).click();
  await expect(page.getByRole("heading", { name: /version 1/ })).toBeVisible();
}

async function sendReply(page: Page, text: string, version: number) {
  await page.getByLabel("The client replied? Paste it here").fill(text);
  await page.getByRole("button", { name: "Update the brief" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`version ${version}`) })).toBeVisible();
}

const step = (page: Page, name: "Review" | "Brief" | "Questions") => page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: new RegExp(name) });

test("a Hinglish request: no, wish and vague are told apart, with reasons", async ({ page }) => {
  await reviewExample(page);
  const main = page.getByRole("main");
  await expect(main.getByText("“Blog nahi chahiye”").first()).toBeVisible();
  await expect(main.getByText(/Said with "ho to accha", so it is a wish/)).toBeVisible();
  await expect(main.getByText(/accha sa design/).first()).toBeVisible();
  // One "no" is shown once.
  const no = page.locator('[role="button"][title^="Not wanted"]');
  await expect(no).toHaveCount(1);
  // A highlight in the message explains itself.
  await no.click();
  await expect(main.getByText("The client said they don't want this.").first()).toBeVisible();
});

test("the client's reply makes version 2 and says what changed", async ({ page }) => {
  await reviewExample(page);
  await sendReply(page, "Budget 18k final. Photos aur content main bhej dunga. Domain nahi hai, aap le lo.", 2);
  await expect(page.getByText(/What the reply changed/)).toBeVisible();
  await expect(page.getByText(/Changed Budget/)).toBeVisible();
  await page.getByRole("button", { name: "Undo last reply" }).click();
  await expect(page.getByRole("heading", { name: /version 1/ })).toBeVisible();
});

test("answer link: the client taps answers, and pasting them back updates the brief", async ({ page, context }) => {
  await reviewExample(page);
  await step(page, "Questions").click();
  const link = await page.getByRole("link", { name: "Preview link" }).getAttribute("href");
  expect(link).toMatch(/\/answer#(?:z|s\.)/);

  const client = await context.newPage();
  await client.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }));
  await client.goto(link!);
  await expect(client.getByText(/Quote bhejne se pehle/)).toBeVisible();
  await client.getByRole("button", { name: "Zyada enquiries" }).click();
  await client.getByRole("button", { name: "Abhi chahiye" }).first().click();
  // The live AI can rank the questions differently, so this one may not be in the link.
  const rounds = client.getByRole("button", { name: "2 rounds" });
  if (await rounds.count()) await rounds.first().click();
  await client.getByRole("button", { name: "Mere jawab copy karo" }).click();
  const answers = await clipboard(client);
  expect(answers).toContain("Zyada enquiries");

  await page.bringToFront();
  await step(page, "Review").click();
  await sendReply(page, answers, 2);
  await expect(page.getByText(/What the reply changed/)).toBeVisible();
  await expect(page.getByText(/Zyada enquiries/).first()).toBeVisible();
});

test("brief link without a mailbox: the client copies their agreement, and an edit afterwards is flagged", async ({ page, context }) => {
  await reviewExample(page);
  await step(page, "Brief").click();
  // When a short link can't be saved, the long link carries everything itself.
  await page.route("**/api/link", (r) => r.fulfill({ status: 503, body: "{}" }));
  await page.getByRole("button", { name: "Copy a read-only link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  // Without the mailbox part, the brief falls back to copy and paste.
  const link = (await clipboard(page)).split("~")[0];
  expect(link).toMatch(/\/brief#z/);

  const client = await context.newPage();
  await client.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }));
  await client.goto(link);
  await expect(client.getByRole("heading", { name: "Is this what you want?" })).toBeVisible();
  await client.getByRole("button", { name: "I agree, send it back" }).click();
  await expect(client.getByRole("button", { name: /Copied/ })).toBeVisible();
  const agreement = await clipboard(client);
  expect(agreement).toMatch(/version 1\. Check code: [0-9A-F]{4}-[0-9A-F]{4}/);

  await page.bringToFront();
  await step(page, "Review").click();
  // The sign-off is recorded on this version, and the app opens the brief.
  await page.getByLabel("The client replied? Paste it here").fill(agreement);
  await page.getByRole("button", { name: "Update the brief" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The client agreed to this brief" })).toBeVisible();

  const budget = page.getByLabel("Budget", { exact: true });
  await budget.fill("₹25,000");
  await budget.blur();
  await expect(page.getByRole("status").filter({ hasText: "has changed since" })).toBeVisible();
});

test("a typed message survives a refresh", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("The client's message", { exact: true }).fill("Need a logo for my salon, budget 5k");
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByLabel("The client's message", { exact: true })).toHaveValue("Need a logo for my salon, budget 5k");
});

test("a message that isn't a request gets a plain explanation", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("The client's message", { exact: true }).fill("hi");
  await page.getByRole("button", { name: "Review message" }).click();
  await expect(page.getByText(/doesn.t read like a project request|too short|Paste/).first()).toBeVisible();
});

test("broken links say so instead of breaking", async ({ page }) => {
  await page.goto("/answer#zBROKEN");
  await expect(page.getByText("This link doesn't work")).toBeVisible();
  await page.goto("/brief#zBROKEN");
  await expect(page.getByText("This link doesn't work")).toBeVisible();
});

test("the accuracy page shows the measured numbers", async ({ page }) => {
  await page.goto("/accuracy");
  await expect(page.getByRole("heading", { name: "How accurate is it?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Compared" })).toBeVisible();
  await expect(page.getByText(/99\.\d%/).first()).toBeVisible();
});

test("works on a phone with no sideways scrolling @phone", async ({ page }) => {
  await reviewExample(page);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(wide).toBe(false);
  await sendReply(page, "Budget 18k final.", 2);
});
