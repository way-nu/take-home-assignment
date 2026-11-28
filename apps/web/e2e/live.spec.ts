import { expect, test } from "@playwright/test";

/** Runs against `docker compose up --build`: `pnpm --filter web e2e --project=live`. */
test("the UI reaches the API through the /api rewrite", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
});

// The full upload → extract → review → v2 → carry-over flow needs the documents API and the worker,
// which aren't built yet. It's the same flow re-extraction.spec.ts proves against the mock.
test.fixme("full flow against the real stack", async () => {});
