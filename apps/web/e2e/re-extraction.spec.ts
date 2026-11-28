import { expect, FIXTURE_PDF, test, valueRow } from "./support";

test.describe("Brief §3 re-extraction: reviews carry over where the evidence didn't change", () => {
    test("invoice v2: two changed values pending beside v1's, three carried over; v1 stays readable", async ({
        page,
        mock,
    }) => {
        await mock.extractionTime(3000);
        await page.goto("/documents/doc-invoice-001");
        await expect(page.getByTestId("document-detail-summary")).toContainText("All 5 reviewed");

        await page.getByTestId("document-detail-upload-version").click();
        await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("invoice-001.v2.pdf"));
        await page.getByTestId("upload-dialog-submit").click();
        await expect(page.getByTestId("upload-dialog")).toBeHidden();

        // While v2 runs the reviewer stays on v1, with a banner.
        await expect(page.getByTestId("document-detail-banner-newer")).toContainText("v2 is extracting");
        await expect(page.getByTestId("document-detail-version-pill").first()).toHaveText("v1 · current");

        // The poll swaps to v2 once it's extracted.
        await expect(page.getByTestId("document-detail-banner-newer")).toBeHidden({ timeout: 10_000 });
        await expect(page.getByTestId("document-detail-summary")).toContainText(
            "2 values changed in v2 and need review.",
        );
        await expect(page.getByTestId("document-detail-summary")).toContainText(
            "3 carried over from v1 with their reviews · 0 gaps",
        );
        await expect(page.getByTestId("document-detail-section-changed")).toContainText("Needs review · 2");

        const total = valueRow(page, "total_amount");
        await expect(total).toHaveAttribute("data-change", "changed");
        await expect(total).toContainText("$6,126.45");
        await expect(total.getByTestId("document-detail-previous")).toContainText("$5,230.29");
        await expect(total.getByTestId("document-detail-previous")).toContainText("Approved on v1");

        await expect(page.getByTestId("document-detail-section-carried")).toContainText("Carried over from v1 · 3");
        await expect(valueRow(page, "vendor_name").getByTestId("document-detail-value-state")).toHaveText(
            "Carried over · Corrected",
        );
        await expect(valueRow(page, "invoice_number").getByTestId("document-detail-value-state")).toHaveText(
            "Carried over · Approved",
        );

        // Highlighting uses v2's text, which has the new paragraph.
        await total.getByTestId("document-detail-select").click();
        await expect(page.getByTestId("document-detail-evidence-mark")).toHaveText("Total Due: $6,126.45");

        // v1 is still there, read-only.
        await page.locator('[data-testid="document-detail-history-row"][data-version="1"]').getByRole("link").click();
        await expect(page).toHaveURL(/\?version=1$/);
        await expect(page.getByTestId("document-detail-banner-readonly")).toContainText("read-only");
        await expect(page.getByTestId("document-detail-approve")).toHaveCount(0);
        await expect(page.getByTestId("document-detail-evidence")).toContainText("Total Due: $5,230.29");
    });

    test("a second upload while v2 is running supersedes it", async ({ page, mock }) => {
        await mock.extractionTime(60_000);
        await page.goto("/documents/doc-invoice-001");
        for (let i = 0; i < 2; i += 1) {
            await page.getByTestId("document-detail-upload-version").click();
            await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("invoice-001.v2.pdf"));
            await page.getByTestId("upload-dialog-submit").click();
            await expect(page.getByTestId("upload-dialog")).toBeHidden();
        }
        await expect(page.getByTestId("document-detail-banner-newer")).toContainText("v3 is extracting");
        const v2 = page.locator('[data-testid="document-detail-history-row"][data-version="2"]');
        await expect(v2).toHaveAttribute("data-status", "superseded");
        await expect(v2).toContainText("replaced before extraction finished");
    });
});
