import { test as base, expect, type Page } from "@playwright/test";
import path from "node:path";

type Endpoint =
    | "documents.list"
    | "documents.get"
    | "documents.upload"
    | "documents.uploadVersion"
    | "documents.retry"
    | "values.review"
    | "extraction";

/** The fixture PDFs from the brief, used as real uploads. */
export const FIXTURE_PDF = (name: string): string =>
    path.resolve(import.meta.dirname, "../../../fixtures/documents", name);

export class MockControls {
    constructor(private readonly page: Page) {}

    async scenario(endpoint: Endpoint, name: string): Promise<void> {
        await this.page.evaluate(([e, n]) => window.__mock?.setScenario(e as never, n as string), [endpoint, name]);
    }

    async clear(): Promise<void> {
        await this.page.evaluate(() => window.__mock?.clearScenarios());
    }

    async latency(ms: number): Promise<void> {
        await this.page.evaluate((value) => window.__mock?.setLatency(value), ms);
    }

    async extractionTime(ms: number): Promise<void> {
        await this.page.evaluate((value) => window.__mock?.setExtractionTime(value), ms);
    }
}

/** Every mock test starts from the seed: reset, then a fresh load so the UI reads the reset state. */
export const test = base.extend<{ mock: MockControls }>({
    mock: [
        // `provide` is Playwright's `use`; renamed so the React hooks lint doesn't mistake it for React.use.
        async ({ page }, provide) => {
            await page.goto("/");
            await page.waitForFunction(() => window.__mock !== undefined);
            await page.evaluate(() => window.__mock?.reset());
            const mock = new MockControls(page);
            await mock.latency(100);
            await mock.extractionTime(1500);
            await page.reload();
            await page.waitForFunction(() => window.__mock !== undefined);
            await provide(mock);
        },
        // Runs for every test, so tests that only need the reset don't have to ask for it.
        { auto: true },
    ],
});

export { expect };

export function row(page: Page, docId: string) {
    return page.locator(`[data-testid="documents-list-row"][data-doc-id="${docId}"]`);
}

export function valueRow(page: Page, field: string) {
    return page.locator(`[data-testid="document-detail-value"][data-field="${field}"]`);
}
