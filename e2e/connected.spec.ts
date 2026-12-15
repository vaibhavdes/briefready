import { expect, type Page, test } from "@playwright/test";

// The flows that go through BriefReady's server: answers and sign-offs that
// arrive by themselves, a review opened on another device, the status page,
// and screenshots. They need the store; on a site without one they are skipped.

test.beforeEach(async ({ page, request }) => {
  const f = await (await request.get("/api/analyze")).json();
  test.skip(!f.store, "No store on this site");
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }));
});

const step = (page: Page, name: "Review" | "Brief" | "Questions") => page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: new RegExp(name) });

async function reviewExample(page: Page) {
  await page.goto("/");
  // The example list drifts on wide screens and stops under the pointer, as for a person.
  await page.locator(".drift-box").hover();
  await page.getByRole("button", { name: /Hinglish, on WhatsApp/ }).click();
  await expect(page.getByRole("heading", { name: /version 1/ })).toBeVisible();
}

test("the client sends answers from the link, and they arrive ready to add", async ({ page, context }) => {
  await reviewExample(page);
  await step(page, "Questions").click();
  const link = page.getByRole("link", { name: "Preview link" });
  // A short link: the questions and the mailbox are stored encrypted; the key stays after "#".
  await expect(link).toHaveAttribute("href", /\/answer#s\.[\w-]{22}\.[\w-]{22}$/);
  expect((await link.getAttribute("href"))!.length).toBeLessThan(100);

  const client = await context.newPage();
  await client.goto((await link.getAttribute("href"))!);
  await expect(client.getByText("Aapke jawab seedhe freelancer tak pahunchenge.")).toBeVisible();
  await client.getByRole("button", { name: "Zyada enquiries" }).click();
  await client.getByRole("button", { name: "Jawab bhejo" }).click();
  await expect(client.getByText("Bhej diya. Aapke freelancer ko jawab mil gaye.")).toBeVisible();

  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("The client sent their answers")).toBeVisible();
  await page.getByRole("button", { name: "Add to the conversation" }).click();
  await expect(page.getByRole("heading", { name: /version 2/ })).toBeVisible();
  await expect(page.getByText(/Settled Main goal/)).toBeVisible();
  // Added once: it doesn't come back after a refresh.
  await page.reload();
  await page.getByRole("button", { name: "Continue it" }).click();
  await expect(page.getByRole("heading", { name: /version 2/ })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText("The client sent their answers")).toHaveCount(0);
});

test("the client signs off with their name; you see it, with a receipt", async ({ page, context }) => {
  await reviewExample(page);
  await step(page, "Brief").click();
  await page.getByRole("button", { name: "Copy a read-only link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/brief#s\.[\w-]{22}\.[\w-]{22}$/);

  const client = await context.newPage();
  await client.goto(link);
  await client.getByLabel("Your full name").fill("Sunita Patil");
  await client.getByRole("button", { name: "I agree to version 1" }).click();
  await expect(client.getByText(/Sunita Patil agreed to version 1 on .+ IST/)).toBeVisible();
  await client.getByRole("link", { name: "Open your receipt" }).click();
  await expect(client.getByRole("heading", { name: /Project brief/ })).toBeVisible();
  await expect(client.getByText("Sunita Patil")).toBeVisible();
  await expect(client.getByText(/^[0-9A-F]{4}-[0-9A-F]{4}$/)).toBeVisible();

  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("status").filter({ hasText: /Sunita Patil agreed to this brief on .+ version 1/ })).toBeVisible();
  // Changing the brief afterwards is flagged.
  const budget = page.getByLabel("Budget", { exact: true });
  await budget.fill("₹25,000");
  await budget.blur();
  await expect(page.getByRole("status").filter({ hasText: "has changed since" })).toBeVisible();
});

test("a review opens on another device from its link, and stays in step", async ({ page, browser }) => {
  await reviewExample(page);
  await page.getByRole("button", { name: "Open this review on another device" }).click();
  await page.getByRole("button", { name: "Copy the link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/#open=/);

  // Another device: a fresh browser with nothing saved.
  const other = await browser.newContext();
  const phone = await other.newPage();
  await phone.goto(link);
  await expect(phone.getByRole("heading", { name: /version 1/ })).toBeVisible();
  await expect(phone.getByText("Blog nahi chahiye").first()).toBeVisible();
  expect(phone.url()).not.toContain("#open=");
  await other.close();
});

test("the status page says whether each part works", async ({ page }) => {
  await page.goto("/status");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Every review, with or without AI" })).toBeVisible();
  await expect(page.getByText(/Known message reviewed correctly/)).toBeVisible();
});

test("a screenshot becomes text to check before the review", async ({ page }) => {
  // Reading the image needs Sarvam; here its answer is played back.
  await page.route("**/api/analyze", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), media: true } });
  });
  await page.route("**/api/read/image", (route) =>
    route.fulfill({
      json: {
        blocks: [
          { text: "Ramesh", x1: 0.02, y1: 0.03, x2: 0.3, y2: 0.07 },
          { text: "Website chahiye gym ke liye, budget 20k 10:15 am", x1: 0.04, y1: 0.16, x2: 0.8, y2: 0.23 },
          { text: "Sure, my rate is 30k 10:17 am ✓✓", x1: 0.3, y1: 0.3, x2: 0.96, y2: 0.36 },
          { text: "Blog nahi chahiye", x1: 0.04, y1: 0.4, x2: 0.6, y2: 0.45 },
        ],
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Screenshots of the client's messages").setInputFiles({ name: "chat.png", mimeType: "image/png", buffer: Buffer.from("png") });
  const box = page.getByLabel("The client's message", { exact: true });
  await expect(box).toHaveValue("Client: Website chahiye gym ke liye, budget 20k\nMe: Sure, my rate is 30k\nClient: Blog nahi chahiye");
  await expect(page.getByText(/check the words and who said what/)).toBeVisible();
  await page.getByRole("button", { name: "Review message" }).click();
  await expect(page.getByText("read from a screenshot")).toBeVisible();
  await expect(page.locator('[title^="Set aside"]').filter({ hasText: "Sure, my rate is 30k" })).toBeVisible();
});
