import { expect, FIXTURE_PDF, test } from "./support";

test.describe("Brief §1/§2 upload: instant, then queued → extracting → extracted in the background", () => {
    test("uploads a lease and watches it extract", async ({ page, mock }) => {
        await mock.extractionTime(2500);
        await page.getByTestId("documents-list-upload").click();
        const dialog = page.getByTestId("upload-dialog");
        await expect(dialog).toBeVisible();
        await expect(page.getByTestId("upload-dialog-submit")).toBeDisabled();

        await page.getByTestId("upload-dialog-type-lease").click();
        await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("lease-excerpt-001.pdf"));
        await expect(page.getByTestId("upload-dialog-file-name")).toHaveText("lease-excerpt-001.pdf");
        await page.getByTestId("upload-dialog-submit").click();
        await expect(dialog).toBeHidden();

        const rows = page.getByTestId("documents-list-row");
        await expect(rows).toHaveCount(4);
        const uploaded = rows.filter({ hasText: "lease excerpt 001" });
        await expect(uploaded.getByTestId("documents-list-row-status")).toHaveText(/Queued|Extracting/);
        await expect(uploaded.getByTestId("documents-list-row-status")).toHaveText("Extracting", { timeout: 4000 });
        await expect(uploaded.getByTestId("documents-list-row-progress")).toContainText(
            "Values appear when extraction finishes",
        );
        // Polling every 2 s picks up the finished extraction with no reload.
        await expect(uploaded.getByTestId("documents-list-row-status")).toHaveText("Extracted", { timeout: 8000 });
        await expect(uploaded.getByTestId("documents-list-row-action")).toHaveText("Review 5");
    });

    test("rejects a file that isn't a PDF (415 not_a_pdf)", async ({ page }) => {
        await page.getByTestId("documents-list-upload").click();
        await page.getByTestId("upload-dialog-type-invoice").click();
        await page.getByTestId("upload-dialog-file").setInputFiles({
            name: "invoice.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from("this is plain text, not a pdf"),
        });
        await page.getByTestId("upload-dialog-submit").click();
        await expect(page.getByTestId("upload-dialog-error")).toHaveText(
            "That file isn't a PDF. Pick a .pdf file and try again.",
        );
    });

    for (const [scenario, message] of [
        ["file_too_large", "File is too large. PDFs can be up to 10 MB."],
        ["validation_failed", "Something's missing."],
        ["internal_error", "Upload failed."],
    ] as const) {
        test(`shows friendly text for ${scenario}`, async ({ page, mock }) => {
            await mock.scenario("documents.upload", scenario);
            await page.getByTestId("documents-list-upload").click();
            await page.getByTestId("upload-dialog-type-invoice").click();
            await page.getByTestId("upload-dialog-file").setInputFiles(FIXTURE_PDF("invoice-001.pdf"));
            await page.getByTestId("upload-dialog-submit").click();
            await expect(page.getByTestId("upload-dialog-error")).toContainText(message);
        });
    }
});
