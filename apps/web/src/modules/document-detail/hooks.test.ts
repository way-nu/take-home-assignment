import { afterEach, describe, expect, it, vi } from "vitest";
import { documentsMock } from "@/mock-data/handlers/documents";
import { setExtractionTime } from "@/mock-data/control";
import { pdfFile, useMockClock } from "@/mock-data/test-helpers";
import { initialInput, previewOf } from "./components/correct-form/hooks";
import { failureCopyOf, isSlow } from "./components/extraction-state/hooks";
import {
    bannersOf,
    carriedFromVersion,
    defaultSelection,
    failureCodeOf,
    groupValues,
    isFileFailure,
    pageTitleOf,
} from "./hooks";

afterEach(() => {
    vi.useRealTimers();
});

describe("groupValues", () => {
    it("orders a v1 document: gaps, then pending", async () => {
        const report = await documentsMock.get("doc-report-001");
        const groups = groupValues(report.values);
        expect(groups.gaps.map((v) => v.field)).toEqual(["median_household_income"]);
        expect(groups.pending).toHaveLength(5);
        expect(groups.changed).toHaveLength(0);
        expect(defaultSelection(report.values)).toBe(groups.pending[0]?.id);
    });

    it("splits invoice v2 into two changed and three carried over", async () => {
        const later = useMockClock();
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        later(1000);
        const v2 = await documentsMock.get("doc-invoice-001");
        const groups = groupValues(v2.values);
        expect(groups.changed.map((v) => v.field)).toEqual(["due_date", "total_amount"]);
        expect(groups.carried.map((v) => v.field)).toEqual(["invoice_number", "issue_date", "vendor_name"]);
        expect(carriedFromVersion(groups)).toBe(1);
    });
});

describe("bannersOf", () => {
    it("shows 'v2 is extracting' while the reviewer stays on v1", async () => {
        setExtractionTime(60_000);
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        const view = await documentsMock.get("doc-invoice-001");
        expect(bannersOf(view)).toEqual([{ kind: "newer-running", version: 2 }]);
    });

    it("marks an older version read-only", async () => {
        const later = useMockClock();
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        later(1000);
        const v1 = await documentsMock.get("doc-invoice-001", 1);
        expect(bannersOf(v1)).toEqual([{ kind: "read-only", currentVersion: 2 }]);
    });

    it("offers 'v2 is ready' instead of read-only while a correction is open on v1", async () => {
        const later = useMockClock();
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        later(1000);
        const v1 = await documentsMock.get("doc-invoice-001", 1);
        expect(bannersOf(v1, true)).toEqual([{ kind: "newer-ready", version: 2 }]);
    });

    it("never says 'still reviewing' on a superseded, read-only or failed version", async () => {
        const later = useMockClock();
        setExtractionTime(60_000);
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        later(500);
        const v2 = await documentsMock.get("doc-invoice-001", 2);
        expect(v2.status).toBe("superseded");
        expect(bannersOf(v2)).toEqual([]);
        // Older and not current: read-only only, even with v3 still extracting.
        setExtractionTime(100);
        later(5_000);
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        const v1 = await documentsMock.get("doc-invoice-001", 1);
        expect(bannersOf(v1)).toEqual([{ kind: "read-only", currentVersion: 3 }]);
    });
});

describe("failures", () => {
    it("reads the code off a version's error and tells file problems apart", () => {
        expect(failureCodeOf("unreadable_pdf: Invalid PDF structure.")).toBe("unreadable_pdf");
        expect(failureCodeOf(null)).toBeNull();
        expect(isFileFailure("encrypted_pdf: No password given")).toBe(true);
        expect(isFileFailure("no_text: No extractable text (scanned PDF?)")).toBe(true);
        expect(isFileFailure("llm_timeout: Gemini didn't respond within 60 s")).toBe(false);
    });

    it("gives file problems their own copy and makes Retry secondary", async () => {
        const view = await documentsMock.get("doc-report-001");
        expect(failureCopyOf({ ...view, error: "unreadable_pdf: Invalid PDF structure." })).toMatchObject({
            title: "This file can't be read",
            fileProblem: true,
        });
        expect(failureCopyOf({ ...view, error: "llm_error: boom" })).toMatchObject({
            title: "Extraction failed",
            fileProblem: false,
        });
    });
});

describe("isSlow", () => {
    it("flags a version queued or extracting with no change for over a minute", () => {
        const updatedAt = "2026-11-28T10:00:00.000Z";
        const at = (seconds: number) => Date.parse(updatedAt) + seconds * 1000;
        expect(isSlow({ status: "extracting", updatedAt }, at(30))).toBe(false);
        expect(isSlow({ status: "extracting", updatedAt }, at(61))).toBe(true);
        expect(isSlow({ status: "queued", updatedAt }, at(61))).toBe(true);
        expect(isSlow({ status: "extracted", updatedAt }, at(600))).toBe(false);
    });
});

describe("pageTitleOf", () => {
    it("names the document in the browser tab", async () => {
        const view = await documentsMock.get("doc-invoice-001");
        expect(pageTitleOf(view)).toBe(`Invoice — ${view.title} · Extract Review`);
    });
});

describe("correct form", () => {
    it("starts from the value as a person types it and previews how it'll be stored", async () => {
        const report = await documentsMock.get("doc-report-001");
        const rent = report.values.find((v) => v.field === "average_rent_1br");
        const vacancy = report.values.find((v) => v.field === "vacancy_rate");
        if (!rent || !vacancy) throw new Error("fixture fields missing");
        expect(initialInput(rent)).toBe("$1,985.00");
        expect(initialInput(vacancy)).toBe("4.2%");
        expect(previewOf(rent, "$1,985")).toEqual({ text: "Money, saved as 1985.00 USD", valid: true });
        expect(previewOf(vacancy, "high").valid).toBe(false);
        expect(previewOf(vacancy, "").text).toBe("Example: 4.2%");
        expect(previewOf(rent, "lots").text).toBe("Doesn't look like an amount yet. Try $1,985.00");
    });
});
