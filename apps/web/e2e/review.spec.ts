import { expect, test, valueRow } from "./support";

test.describe("Brief §4 review: approve or correct each value against its quote; gaps always visible", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("/documents/doc-report-001");
        await expect(page.getByTestId("document-detail-section-gaps")).toBeVisible();
    });

    test("the gap is shown first with its reason, and the quote of the selected value is highlighted", async ({
        page,
    }) => {
        await expect(page.getByTestId("document-detail-section-gaps")).toContainText("Gaps · 1");
        await expect(page.getByTestId("document-detail-gap-reason")).toContainText(
            "Not in document. The report covers vacancy and rents",
        );
        await expect(page.getByTestId("document-detail-evidence-mark")).toHaveText("Reporting Period: Q3 2025");

        await valueRow(page, "average_rent_1br").getByTestId("document-detail-select").click();
        await expect(page.getByTestId("document-detail-evidence-mark")).toHaveText(
            "one-bedroom unit reached $1,985 per month",
        );
        await expect(page.getByTestId("document-detail-evidence-caption")).toHaveText(
            "Showing quote for average_rent_1br",
        );
    });

    test("approve and confirm-not-in-document move values to Reviewed and update progress", async ({ page }) => {
        await valueRow(page, "report_quarter").getByTestId("document-detail-approve").click();
        await expect(page.getByTestId("document-detail-section-reviewed")).toContainText("Reviewed · 1");
        await valueRow(page, "median_household_income").getByTestId("document-detail-confirm-gap").click();
        await expect(page.getByTestId("document-detail-section-reviewed")).toContainText("Reviewed · 2");
        await expect(page.getByTestId("document-detail-section-gaps")).toHaveCount(0);
        await expect(valueRow(page, "median_household_income").getByTestId("document-detail-value-state")).toHaveText(
            "Confirmed not in document",
        );
        await expect(page.getByTestId("document-detail-summary")).toContainText("4 pending");

        await page.getByTestId("document-detail-back").click();
        await expect(
            page.locator('[data-doc-id="doc-report-001"]').getByTestId("documents-list-row-progress"),
        ).toContainText("4 pending · 2 approved");
    });

    test("correct: typed error for bad input, then the correction is saved beside the extracted value", async ({
        page,
    }) => {
        const rent = valueRow(page, "average_rent_1br");
        await rent.getByTestId("document-detail-correct").click();
        const input = page.getByTestId("document-detail-correct-value");
        await expect(input).toHaveValue("$1,985.00");
        await input.fill("roughly two grand");
        await page.getByTestId("document-detail-correct-save").click();
        await expect(page.getByTestId("document-detail-review-error")).toContainText(
            "That doesn't look like an amount. Use a format like $1,985.00.",
        );

        await input.fill("$1,990");
        await expect(page.getByTestId("document-detail-correct-preview")).toHaveText("Money, saved as 1990.00 USD");
        await page.getByTestId("document-detail-correct-note").fill("Asking rent, not achieved rent");
        await page.getByTestId("document-detail-correct-save").click();
        await expect(rent.getByTestId("document-detail-value-state")).toHaveText("Corrected");
        await expect(rent).toContainText("$1,990.00");
        await expect(rent).toContainText("Extracted as “$1,985.00 USD” · note: Asking rent, not achieved rent");
    });

    test("add a value to a gap", async ({ page }) => {
        await valueRow(page, "median_household_income").getByTestId("document-detail-add-value").click();
        await page.getByTestId("document-detail-correct-value").fill("$78,500");
        await page.getByTestId("document-detail-correct-save").click();
        await expect(valueRow(page, "median_household_income").getByTestId("document-detail-value-state")).toHaveText(
            "Corrected",
        );
        await expect(valueRow(page, "median_household_income")).toContainText("$78,500.00");
    });

    for (const [scenario, message] of [
        ["version_not_current", "A newer version finished extracting. This review wasn't saved."],
        ["value_not_found", "This value no longer exists."],
        ["internal_error", "Couldn't save the review."],
    ] as const) {
        test(`review error ${scenario} is shown on the row`, async ({ page, mock }) => {
            await mock.scenario("values.review", scenario);
            await valueRow(page, "market_area").getByTestId("document-detail-approve").click();
            await expect(valueRow(page, "market_area").getByTestId("document-detail-review-error")).toContainText(
                message,
            );
        });
    }
});

test("document not found", async ({ page }) => {
    await page.goto("/documents/doc-does-not-exist");
    await expect(page.getByTestId("document-detail-error")).toContainText("Document not found");
});
