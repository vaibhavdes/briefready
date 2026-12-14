import { defineConfig, devices } from "@playwright/test";

// Browser tests of the whole flow. By default they start the built app on
// port 3100 with no AI key, so every run gives the same review, and with the
// store in memory. Set
// BASE_URL to run the same tests against the live site instead.
const live = process.env.BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 45_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: live ?? "http://localhost:3100",
    // Locally, use the Chrome that is already installed.
    channel: process.env.CI ? undefined : "chrome",
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome" } },
    { name: "phone", use: { ...devices["Pixel 7"], channel: process.env.CI ? undefined : "chrome" }, grep: /@phone/ },
  ],
  webServer: live
    ? undefined
    : {
        command: "npm run start -- -p 3100",
        url: "http://localhost:3100",
        reuseExistingServer: !process.env.CI,
        // The mailbox and saved links use a store in memory, so nothing leaves the machine.
        env: { SARVAM_API_KEY: "", GROQ_API_KEY: "", KV_REST_API_URL: "", KV_REST_API_TOKEN: "", BRIEFREADY_MEMORY_STORE: "1" },
        timeout: 60_000,
      },
});
