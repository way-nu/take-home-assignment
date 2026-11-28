import { expect, row, test } from "./support";

test.describe("Brief §4 list: every document with status, version and review progress, attention first", () => {
    test("seeded documents, sorted by what needs attention", async ({ page }) => {
        const rows = page.getByTestId("documents-list-row");
        await expect(rows).toHaveCount(3);
        await expect(rows.nth(0)).toHaveAttribute("data-doc-id", "doc-report-001");
        await expect(rows.nth(2)).toHaveAttribute("data-doc-id", "doc-invoice-001");
        await expect(page.getByTestId("documents-list-summary")).toHaveText("3 documents · 2 need review");

        const report = row(page, "doc-report-001");
        await expect(report.getByTestId("documents-list-row-status")).toHaveText("Extracted");
        await expect(report.getByTestId("documents-list-row-progress")).toContainText("5 pending · 1 gap");
        await expect(report.getByTestId("documents-list-row-action")).toHaveText("Review 6");
        await expect(row(page, "doc-invoice-001").getByTestId("documents-list-row-progress")).toContainText(
            "All 5 reviewed",
        );
    });

    test("empty list", async ({ page, mock }) => {
        await mock.scenario("documents.list", "empty");
        await page.reload();
        await expect(page.getByTestId("documents-list-empty")).toContainText("No documents yet");
        await expect(page.getByTestId("documents-list-empty").getByTestId("documents-list-upload")).toBeVisible();
    });

    test("load error, then retry recovers", async ({ page, mock }) => {
        await mock.scenario("documents.list", "internal_error");
        await page.reload();
        await expect(page.getByTestId("documents-list-error")).toContainText("Couldn't load documents");
        await mock.clear();
        await page.getByTestId("documents-list-error-retry").click();
        await expect(page.getByTestId("documents-list-row")).toHaveCount(3);
    });

    test("opens a document from its row", async ({ page }) => {
        await row(page, "doc-report-001").getByTestId("documents-list-row-action").click();
        await expect(page).toHaveURL(/\/documents\/doc-report-001$/);
        await expect(page.getByTestId("document-detail-title")).toHaveText(
            "Market report excerpt — Eastport Rental Market, Q3",
        );
    });
});
