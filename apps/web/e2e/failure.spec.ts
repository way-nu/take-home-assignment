import { expect, FIXTURE_PDF, test } from "./support";

test.describe("Brief §2 failure is a state: visible error and a Retry", () => {
    test("failed extraction shows the error, retry runs it again", async ({ page, mock }) => {
        await mock.scenario("extraction", "failed");
        await page.getByTestId("documents-list-upload").click();
        await page.getByTestId("upload-dialog-type-market_report").click();
        await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("market-report-excerpt-001.pdf"));
        await page.getByTestId("upload-dialog-submit").click();

        const uploaded = page.getByTestId("documents-list-row").filter({ hasText: "market report excerpt 001" });
        await expect(uploaded.getByTestId("documents-list-row-status")).toHaveText("Failed", { timeout: 8000 });
        // Failed documents sort to the top.
        await expect(page.getByTestId("documents-list-row").first()).toContainText("market report excerpt 001");

        await uploaded.getByTestId("documents-list-row-title").click();
        await expect(page.getByTestId("document-detail-failed")).toContainText("Extraction failed");
        await expect(page.getByTestId("document-detail-failed-error")).toContainText("llm_timeout");

        await mock.clear();
        // Long enough to see the extracting state between two 2 s polls.
        await mock.extractionTime(5000);
        await page.getByTestId("document-detail-retry").click();
        await expect(page.getByTestId("document-detail-status")).toHaveText(/Queued|Extracting/);
        await expect(page.getByTestId("document-detail-extracting")).toBeVisible({ timeout: 5000 });
        await expect(page.getByTestId("document-detail-section-gaps")).toBeVisible({ timeout: 10_000 });
        await expect(page.getByTestId("document-detail-status")).toHaveText("Extracted");
    });

    test("retrying something that isn't failed explains why (409 not_retryable)", async ({ page, mock }) => {
        await mock.scenario("extraction", "failed");
        await page.getByTestId("documents-list-upload").click();
        await page.getByTestId("upload-dialog-type-lease").click();
        await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("lease-excerpt-001.pdf"));
        await page.getByTestId("upload-dialog-submit").click();
        const uploaded = page.getByTestId("documents-list-row").filter({ hasText: "lease excerpt 001" });
        await expect(uploaded.getByTestId("documents-list-row-status")).toHaveText("Failed", { timeout: 8000 });
        await uploaded.getByTestId("documents-list-row-title").click();

        await mock.scenario("documents.retry", "not_retryable");
        await page.getByTestId("document-detail-retry").click();
        await expect(page.getByTestId("document-detail-failed")).toContainText(
            "This version is already being extracted.",
        );
    });
});
