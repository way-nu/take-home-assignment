import { afterEach, describe, expect, it, vi } from "vitest";
import { documentsMock } from "@/mock-data/handlers/documents";
import { setExtractionTime, setScenario } from "@/mock-data/control";
import { pdfFile, useMockClock } from "@/mock-data/test-helpers";
import { progressParts, statusVersionOf } from "./components/document-row/hooks";
import { attentionOf, needsReviewCount, sortByAttention, subtitleOf, summarize } from "./hooks";

afterEach(() => {
    vi.useRealTimers();
});

describe("documents list logic", () => {
    it("puts documents with something to review before finished ones", async () => {
        const sorted = sortByAttention(await documentsMock.list());
        expect(sorted.map((d) => d.id)).toEqual(["doc-report-001", "doc-lease-001", "doc-invoice-001"]);
        expect(sorted.map(attentionOf)).toEqual(["review", "review", "done"]);
        expect(sorted.map(needsReviewCount)).toEqual([6, 5, 0]);
    });

    it("sorts a failed extraction first and a running one after the reviews", async () => {
        const later = useMockClock();
        setScenario("extraction", "failed");
        const failed = await documentsMock.upload({ type: "invoice", file: pdfFile("a.pdf") });
        later(1000);
        // The mock moves state forward on each call: read once so the failure lands before switching scenario.
        expect((await documentsMock.get(failed.id)).status).toBe("failed");
        setScenario("extraction", "stuck");
        setExtractionTime(60_000);
        const running = await documentsMock.upload({ type: "lease", file: pdfFile("b.pdf") });

        const sorted = sortByAttention(await documentsMock.list());
        expect(sorted[0]?.id).toBe(failed.id);
        expect(sorted.at(-2)?.id).toBe(running.id);
        expect(summarize(sorted)).toBe("5 documents · 2 need review · 1 queued · 1 failed");
    });

    it("describes each row", async () => {
        const list = await documentsMock.list();
        const report = list.find((d) => d.id === "doc-report-001");
        const invoice = list.find((d) => d.id === "doc-invoice-001");
        if (!report || !invoice) throw new Error("seed missing");
        expect(subtitleOf(report)).toBe("Market report · extracted 12 min ago");
        expect(progressParts(report).map((p) => p.text)).toEqual(["5 pending", "1 gap"]);
        expect(progressParts(invoice).map((p) => p.text)).toEqual(["All 5 reviewed", "4 approved", "1 corrected"]);
    });

    it("labels the status with its version when a newer version failed beside the current one", async () => {
        const later = useMockClock();
        setScenario("extraction", "failed");
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        later(10_000);
        const invoice = (await documentsMock.list()).find((d) => d.id === "doc-invoice-001");
        if (!invoice) throw new Error("seed missing");
        expect(invoice.currentVersion).toBe(1);
        expect(invoice.latest.status).toBe("failed");
        expect(statusVersionOf(invoice)).toBe(2);
        const report = (await documentsMock.list()).find((d) => d.id === "doc-report-001");
        expect(report && statusVersionOf(report)).toBeNull();
    });
});
