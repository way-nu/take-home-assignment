import { defineConfig, devices } from "@playwright/test";

/** Mock UI runs on its own port so it never collides with `pnpm dev` (3000) or docker compose. */
const MOCK_PORT = 3100;
const LIVE_URL = process.env.E2E_LIVE_URL ?? "http://localhost:3000";
const liveOnly = process.argv.some((arg) => arg === "--project=live");

export default defineConfig({
    testDir: "./e2e",
    fullyParallel: false,
    workers: 1,
    retries: process.env.CI ? 1 : 0,
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
    },
    projects: [
        {
            name: "mock",
            testIgnore: /live\.spec\.ts/,
            use: {
                ...devices["Desktop Chrome"],
                viewport: { width: 1440, height: 900 },
                baseURL: `http://localhost:${MOCK_PORT}`,
            },
        },
        {
            // Full stack: `docker compose up --build` first.
            name: "live",
            testMatch: /live\.spec\.ts/,
            use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, baseURL: LIVE_URL },
        },
    ],
    webServer: liveOnly
        ? undefined
        : {
              command: `next dev --port ${MOCK_PORT}`,
              env: { NEXT_PUBLIC_MOCK_API: "true" },
              url: `http://localhost:${MOCK_PORT}`,
              reuseExistingServer: !process.env.CI,
              timeout: 120_000,
          },
});
