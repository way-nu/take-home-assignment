import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Runs against the real stack: `docker compose up --build`, then `pnpm --filter web e2e --project=live`.
 * Rows are found by the id the API returned, so other documents in the dev database don't matter.
 */
const FIXTURE_PDF = (name: string): string => path.resolve(import.meta.dirname, "../../../fixtures/documents", name);

async function uploadFromList(page: Page, type: string, file: string): Promise<string> {
    await page.goto("/");
    await page.getByTestId("documents-list-upload").first().click();
    await page.getByTestId(`upload-dialog-type-${type}`).click();
    await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF(file));
    const response = page.waitForResponse((r) => r.url().endsWith("/api/documents") && r.request().method() === "POST");
    await page.getByTestId("upload-dialog-submit").click();
    const res = await response;
    expect(res.status(), "upload is accepted for background extraction").toBe(202);
    await expect(page.getByTestId("upload-dialog")).toBeHidden();
    return ((await res.json()) as { id: string }).id;
}

test("the UI reaches the API through the /api rewrite", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
});

test("Brief §1 upload: accepted right away and listed while it waits for extraction", async ({ page }) => {
    const id = await uploadFromList(page, "lease", "lease-excerpt-001.pdf");
    const row = page.locator(`[data-testid="documents-list-row"][data-doc-id="${id}"]`);
    await expect(row).toBeVisible();
    await expect(row.getByTestId("documents-list-row-title")).toHaveText("lease excerpt 001");
    await expect(row.getByTestId("documents-list-row-status")).toHaveText(/Queued|Extracting|Extracted/);

    await row.getByTestId("documents-list-row-title").click();
    await expect(page).toHaveURL(new RegExp(`/documents/${id}$`));
    await expect(page.getByTestId("document-detail-title")).toHaveText("lease excerpt 001");
});

test("Brief §3 new version: a second upload while the first waits supersedes it", async ({ page }) => {
    const id = await uploadFromList(page, "invoice", "invoice-001.pdf");
    await page.goto(`/documents/${id}`);
    await page.getByTestId("document-detail-upload-version").click();
    await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("invoice-001.v2.pdf"));
    const response = page.waitForResponse((r) => r.url().endsWith(`/api/documents/${id}/versions`));
    await page.getByTestId("upload-dialog-submit").click();
    const body = (await (await response).json()) as { version: number };
    expect(body.version).toBe(2);

    const history = page.getByTestId("document-detail-history");
    await expect(history).toContainText("Versions · 2");
    await expect(history.locator('[data-version="2"]')).toBeVisible();
});

test("upload errors come back from the API as friendly text", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("documents-list-upload").first().click();
    await page.getByTestId("upload-dialog-type-invoice").click();
    await page.getByTestId("upload-dialog-file").setInputFiles({
        name: "invoice.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("plain text pretending to be a pdf"),
    });
    await page.getByTestId("upload-dialog-submit").click();
    await expect(page.getByTestId("upload-dialog-error")).toHaveText(
        "That file isn't a PDF. Pick a .pdf file and try again.",
    );
});

test("an unknown document shows not found", async ({ page }) => {
    await page.goto("/documents/00000000-0000-0000-0000-000000000000");
    await expect(page.getByTestId("document-detail-error")).toContainText("Document not found");
});

// Needs the worker (CP3) and the review endpoint (CP4).
test.fixme("full flow: upload → extract → review → v2 → carry-over", async () => {});
