import { expect, test } from "./support";

const VIEWPORTS = [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
];

test.describe("Desktop-first layout that still works at tablet width", () => {
    for (const viewport of VIEWPORTS) {
        test(`${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
            await page.setViewportSize(viewport);
            await page.goto("/");
            await expect(page.getByTestId("documents-list-row")).toHaveCount(3);
            const pageScroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(pageScroll, "the page itself never scrolls sideways").toBeLessThanOrEqual(0);
            await page.screenshot({ path: testInfo.outputPath(`list-${viewport.width}.png`), fullPage: true });

            await page.goto("/documents/doc-report-001");
            await expect(page.getByTestId("document-detail-evidence")).toBeVisible();
            const values = await page.getByTestId("document-detail-section-gaps").boundingBox();
            const evidence = await page.getByTestId("document-detail-evidence").boundingBox();
            if (!values || !evidence) throw new Error("panes not rendered");
            if (viewport.width >= 1024) {
                expect(evidence.x, "two panes: text to the right of the values").toBeGreaterThan(
                    values.x + values.width,
                );
            } else {
                expect(evidence.y, "stacked: text below the values").toBeGreaterThan(values.y);
            }
            const detailScroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(detailScroll).toBeLessThanOrEqual(0);
            await page.screenshot({ path: testInfo.outputPath(`detail-${viewport.width}.png`), fullPage: true });
        });
    }
});
