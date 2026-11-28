import type { Page } from "@playwright/test";
import { expect, FIXTURE_PDF, test, valueRow } from "./support";

const STORE_KEY = "doc-review.mock-db.v1";

async function storeCounts(page: Page): Promise<{ documents: number; reviews: number }> {
    return page.evaluate((key) => {
        const state = JSON.parse(localStorage.getItem(key) ?? "{}") as { documents?: unknown[]; reviews?: unknown[] };
        return { documents: state.documents?.length ?? 0, reviews: state.reviews?.length ?? 0 };
    }, STORE_KEY);
}

test.describe("Brief §1 ingest: one upload is one document, even on a slow network", () => {
    test("submitting the upload form twice creates one document", async ({ page, mock }) => {
        await mock.latency(800);
        await expect(page.getByTestId("documents-list-row")).toHaveCount(3);
        const before = await storeCounts(page);

        await page.getByTestId("documents-list-upload").click();
        await page.getByTestId("upload-dialog-type-lease").click();
        await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("lease-excerpt-001.pdf"));
        // Two submits in the same tick: faster than React can re-render the disabled button.
        await page.evaluate(() => {
            const form = document.querySelector<HTMLFormElement>('[data-testid="upload-dialog"] form');
            form?.requestSubmit();
            form?.requestSubmit();
        });
        await expect(page.getByTestId("upload-dialog")).toBeHidden({ timeout: 5000 });
        await expect(page.getByTestId("documents-list-row")).toHaveCount(4);
        expect((await storeCounts(page)).documents).toBe(before.documents + 1);
    });

    test("a file over 10 MB is stopped before it's sent", async ({ page }) => {
        await page.getByTestId("documents-list-upload").click();
        await page.getByTestId("upload-dialog-type-invoice").click();
        await page.getByTestId("upload-dialog-file").setInputFiles({
            name: "big.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 0x25),
        });
        await expect(page.getByTestId("upload-dialog-error")).toContainText("File is too large.");
        await expect(page.getByTestId("upload-dialog-submit")).toBeDisabled();
    });

    test("closing the upload dialog gives focus back to the button that opened it", async ({ page }) => {
        const opener = page.getByTestId("documents-list-upload");
        await opener.click();
        await expect(page.getByTestId("upload-dialog")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("upload-dialog")).toBeHidden();
        await expect(opener).toBeFocused();
    });
});

test.describe("Brief §4 review: one click is one review", () => {
    test("double-clicking Approve writes one review", async ({ page, mock }) => {
        await page.goto("/documents/doc-report-001");
        await expect(page.getByTestId("document-detail-section-gaps")).toBeVisible();
        await mock.latency(800);
        const before = await storeCounts(page);
        await valueRow(page, "report_quarter")
            .getByTestId("document-detail-approve")
            .evaluate((button: HTMLButtonElement) => {
                button.click();
                button.click();
            });
        await expect(page.getByTestId("document-detail-section-reviewed")).toContainText("Reviewed · 1", {
            timeout: 5000,
        });
        expect((await storeCounts(page)).reviews).toBe(before.reviews + 1);
    });
});

test.describe("Brief §3 re-extraction: the reviewer is never moved mid-edit", () => {
    test("a superseded version has no 'still reviewing' banner", async ({ page, mock }) => {
        await mock.extractionTime(60_000);
        await page.goto("/documents/doc-invoice-001");
        for (let i = 0; i < 2; i += 1) {
            await page.getByTestId("document-detail-upload-version").click();
            await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("invoice-001.v2.pdf"));
            await page.getByTestId("upload-dialog-submit").click();
            await expect(page.getByTestId("upload-dialog")).toBeHidden();
        }
        await page.goto("/documents/doc-invoice-001?version=2");
        await expect(page.getByTestId("document-detail-superseded")).toBeVisible();
        await expect(page.getByTestId("document-detail-banner-newer")).toHaveCount(0);
    });

    test("a half-typed correction survives a newer version finishing, and moves to it", async ({ page, mock }) => {
        await mock.extractionTime(4000);
        await page.goto("/documents/doc-invoice-001");
        await expect(page.getByTestId("document-detail-summary")).toContainText("All 5 reviewed");

        await page.getByTestId("document-detail-upload-version").click();
        await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("invoice-001.v2.pdf"));
        await page.getByTestId("upload-dialog-submit").click();
        await expect(page.getByTestId("document-detail-banner-newer")).toContainText("v2 is extracting");

        await valueRow(page, "vendor_name").getByTestId("document-detail-correct").click();
        const input = page.getByTestId("document-detail-correct-value");
        await input.fill("Meridian Draft Supplies");

        // v2 finishes: the page stays on v1 with the form and offers v2 instead.
        await expect(page.getByTestId("document-detail-banner-ready")).toContainText("v2 is ready", {
            timeout: 10_000,
        });
        await expect(input).toHaveValue("Meridian Draft Supplies");
        await expect(input).toBeFocused();
        await expect(page.getByTestId("document-detail-version-pill").first()).toContainText("v1");

        await page.getByTestId("document-detail-open-newer").click();
        await expect(page.getByTestId("document-detail-banner-ready")).toHaveCount(0);
        await expect(page.getByTestId("document-detail-summary")).toContainText("2 values changed in v2");
        await expect(page.getByTestId("document-detail-correct-value")).toHaveValue("Meridian Draft Supplies");
        await page.getByTestId("document-detail-correct-save").click();
        await expect(valueRow(page, "vendor_name")).toContainText("Meridian Draft Supplies");
        await expect(page.getByTestId("document-detail-correct-form")).toHaveCount(0);
    });
});

test.describe("Brief §2 failure is a state: a file problem says what to do", () => {
    for (const [scenario, title] of [
        ["unreadable_pdf", "This file can't be read"],
        ["encrypted_pdf", "This PDF is password-protected"],
    ] as const) {
        test(`${scenario}: explains it and suggests a new version`, async ({ page, mock }) => {
            await mock.scenario("extraction", scenario);
            await page.getByTestId("documents-list-upload").click();
            await page.getByTestId("upload-dialog-type-lease").click();
            await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("lease-excerpt-001.pdf"));
            await page.getByTestId("upload-dialog-submit").click();
            const uploaded = page.getByTestId("documents-list-row").filter({ hasText: "lease excerpt 001" });
            await expect(uploaded.getByTestId("documents-list-row-status")).toHaveText("Failed", { timeout: 8000 });
            await uploaded.getByTestId("documents-list-row-title").click();

            await expect(page.getByTestId("document-detail-failed-title")).toHaveText(title);
            await expect(page.getByTestId("document-detail-failed-body")).toContainText("Upload a");
            await expect(page.getByTestId("document-detail-failed-error")).toContainText(scenario);
            await expect(page.getByTestId("document-detail-retry")).toBeVisible();
            await expect(page).toHaveTitle(/^Lease — lease excerpt 001 · Extract Review$/);
        });
    }

    test("service_unavailable on the list says the server is having trouble", async ({ page, mock }) => {
        await mock.scenario("documents.list", "service_unavailable");
        await page.reload();
        await expect(page.getByTestId("documents-list-error")).toContainText("having trouble reaching its database");
    });
});
