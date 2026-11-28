import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/services/api-error";
import { documentsMock } from "@/mock-data/handlers/documents";
import { valuesMock } from "@/mock-data/handlers/values";
import { setExtractionTime, setScenario } from "./control";
import { findSpan } from "./simulate";
import { pdfFile, useMockClock } from "./test-helpers";

afterEach(() => {
    vi.useRealTimers();
});

async function expectApiError(promise: Promise<unknown>, code: string, status: number): Promise<void> {
    const error = await promise.then(
        () => null,
        (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code, status });
}

describe("seed", () => {
    it("has the three fixture documents at v1", async () => {
        const list = await documentsMock.list();
        expect(list.map((d) => d.id).sort()).toEqual(["doc-invoice-001", "doc-lease-001", "doc-report-001"]);
        expect(list.every((d) => d.currentVersion === 1 && d.latest.status === "extracted")).toBe(true);
    });

    it("has exactly one gap: the market report's median household income", async () => {
        const report = await documentsMock.get("doc-report-001");
        const gaps = report.values.filter((v) => v.value === null);
        expect(gaps.map((g) => g.field)).toEqual(["median_household_income"]);
        expect(gaps[0]?.gap?.code).toBe("NOT_IN_DOCUMENT");
        expect(report.progress).toMatchObject({ pending: 5, gaps: 1, total: 6 });
    });

    it("has invoice v1 fully reviewed, vendor corrected", async () => {
        const invoice = await documentsMock.get("doc-invoice-001");
        expect(invoice.progress).toMatchObject({ approved: 4, corrected: 1, pending: 0 });
        const vendor = invoice.values.find((v) => v.field === "vendor_name");
        expect(vendor?.effectiveValue).toBe("Meridian Office Supplies LLC");
        expect(vendor?.value).toBe("MERIDIAN OFFICE SUPPLIES LLC");
    });

    it("points every evidence span at its quote in the raw text", async () => {
        const lease = await documentsMock.get("doc-lease-001");
        const term = lease.values.find((v) => v.field === "term_months");
        expect(term?.evidenceSpan).not.toBeNull();
        const [start, end] = term?.evidenceSpan ?? [0, 0];
        // The quote crosses a line break in the stored text.
        expect(lease.parsedText?.slice(start, end)).toBe("twenty-four (24)\nmonths");
    });
});

describe("findSpan", () => {
    it("matches whitespace-insensitively and returns raw offsets", () => {
        expect(findSpan("a  Total\nDue: $1 b", "Total Due: $1")).toEqual([3, 16]);
        expect(findSpan("nothing here", "Total Due")).toBeNull();
    });
});

describe("re-extraction (invoice v2)", () => {
    it("leaves exactly two values pending and carries three over", async () => {
        const later = useMockClock();
        const upload = await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        expect(upload).toMatchObject({ version: 2, status: "queued", supersededVersions: [] });

        const during = await documentsMock.get("doc-invoice-001");
        expect(during.version).toBe(1); // still reviewing v1 while v2 runs
        expect(during.latest).toMatchObject({ version: 2, status: "queued" });

        later(1000);
        const v2 = await documentsMock.get("doc-invoice-001");
        expect(v2.version).toBe(2);
        expect(v2.progress).toEqual({
            version: 2,
            pending: 2,
            approved: 0,
            corrected: 0,
            carriedOver: 3,
            gaps: 0,
            total: 5,
        });
        const changed = v2.values.filter((v) => v.changeStatus === "changed").map((v) => v.field);
        expect(changed).toEqual(["due_date", "total_amount"]);

        const total = v2.values.find((v) => v.field === "total_amount");
        expect(total?.previous).toMatchObject({
            version: 1,
            value: { amount: "5230.29", currency: "USD" },
            review: { action: "approve" },
        });
        const vendor = v2.values.find((v) => v.field === "vendor_name");
        expect(vendor).toMatchObject({
            reviewState: "carried_over",
            effectiveValue: "Meridian Office Supplies LLC",
            latestReview: { action: "correct", carriedFromVersion: 1 },
        });

        // v1 stays readable, and read-only.
        const v1 = await documentsMock.get("doc-invoice-001", 1);
        expect(v1.parsedText).toContain("Total Due: $5,230.29");
        const v1Value = v1.values[0];
        if (!v1Value) throw new Error("v1 has no values");
        await expectApiError(valuesMock.review(v1Value.id, { action: "approve" }), "version_not_current", 409);
    });

    it("supersedes a version that is still running", async () => {
        setExtractionTime(10_000);
        await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        const second = await documentsMock.uploadVersion("doc-invoice-001", pdfFile("invoice-001.v2.pdf"));
        expect(second).toMatchObject({ version: 3, supersededVersions: [2] });
        const versions = await documentsMock.versions("doc-invoice-001");
        expect(versions.map((v) => [v.version, v.status])).toEqual([
            [3, "queued"],
            [2, "superseded"],
            [1, "extracted"],
        ]);
    });
});

describe("upload", () => {
    it("goes queued -> extracting -> extracted", async () => {
        const later = useMockClock();
        setExtractionTime(2000);
        const { id } = await documentsMock.upload({ type: "lease", file: pdfFile("lease-excerpt-001.pdf") });
        expect((await documentsMock.get(id)).status).toBe("queued");
        later(500);
        expect((await documentsMock.get(id)).status).toBe("extracting");
        later(2000);
        const done = await documentsMock.get(id);
        expect(done.status).toBe("extracted");
        expect(done.values).toHaveLength(5);
    });

    it("rejects files that aren't PDFs or are too big", async () => {
        const text = new File(["hello"], "notes.pdf", { type: "application/pdf" });
        await expectApiError(documentsMock.upload({ type: "invoice", file: text }), "not_a_pdf", 415);

        const big = pdfFile("big.pdf");
        Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 });
        await expectApiError(documentsMock.upload({ type: "invoice", file: big }), "file_too_large", 413);
    });

    it("turns a failed extraction into a state, and retry runs it again", async () => {
        const later = useMockClock();
        setScenario("extraction", "failed");
        const { id } = await documentsMock.upload({ type: "invoice", file: pdfFile("invoice-001.pdf") });
        later(1000);
        const failed = await documentsMock.get(id);
        expect(failed).toMatchObject({ status: "failed", attempts: 1 });
        expect(failed.error).toContain("llm_timeout");

        setScenario("extraction", "stuck");
        await documentsMock.retry(id);
        await expectApiError(documentsMock.retry(id), "not_retryable", 409);
    });
});

describe("review", () => {
    it("approves, corrects with normalisation, and updates progress", async () => {
        const report = await documentsMock.get("doc-report-001");
        const rent = report.values.find((v) => v.field === "average_rent_1br");
        const gap = report.values.find((v) => v.field === "median_household_income");
        if (!rent || !gap) throw new Error("fixture fields missing");

        const corrected = await valuesMock.review(rent.id, { action: "correct", value: "$1,990", note: "Asking rent" });
        expect(corrected.review.correctedValue).toEqual({ amount: "1990.00", currency: "USD" });
        expect(corrected.reviewState).toBe("corrected");

        await valuesMock.review(gap.id, { action: "approve" });
        const after = await documentsMock.get("doc-report-001");
        expect(after.progress).toMatchObject({ pending: 4, gaps: 0, corrected: 1, approved: 1 });
    });

    it("rejects a correction that doesn't parse as the field's type", async () => {
        const invoice = await documentsMock.get("doc-invoice-001");
        const due = invoice.values.find((v) => v.field === "due_date");
        if (!due) throw new Error("due_date missing");
        await expectApiError(
            valuesMock.review(due.id, { action: "correct", value: "next Tuesday" }),
            "invalid_correction",
            422,
        );
    });

    it("serves every named error scenario with its status", async () => {
        setScenario("values.review", "version_not_current");
        await expectApiError(valuesMock.review("any", { action: "approve" }), "version_not_current", 409);
        setScenario("documents.get", "document_not_found");
        await expectApiError(documentsMock.get("doc-invoice-001"), "document_not_found", 404);
        setScenario("documents.list", "empty");
        expect(await documentsMock.list()).toEqual([]);
    });
});
