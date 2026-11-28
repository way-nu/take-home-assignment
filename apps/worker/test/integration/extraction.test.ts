import { createReviewsService, ExtractionFailure } from "@app/core";
import { corruptPdf, correctAnswerFor, encryptedPdf } from "@app/core/testing";
import { truncateAll } from "@app/db/testing";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createReconciler } from "@/reconciler";
import { createTestWorker, fixture, gate } from "./support";

const worker = createTestWorker();
const { db, documents, extraction, llm, queue } = worker;

beforeEach(async () => {
    await truncateAll(db);
    queue.enqueued.length = 0;
    llm.requests.length = 0;
    llm.respondWith(correctAnswerFor);
});

afterAll(async () => {
    await worker.close();
});

async function versionId(documentId: string, version: number): Promise<string> {
    const row = await db.documentVersion.findFirstOrThrow({ where: { documentId, version }, select: { id: true } });
    return row.id;
}

async function uploadAndExtract(type: "invoice" | "lease" | "market_report", file: string) {
    const { id } = await documents.upload({ type, ...fixture(file) });
    const outcome = await extraction.process(await versionId(id, 1));
    return { id, outcome };
}

describe("extracting a version", () => {
    it("parses once, stores prompt and raw answer, and commits values with spans and the one gap", async () => {
        const { id, outcome } = await uploadAndExtract("market_report", "market-report-excerpt-001.pdf");
        expect(outcome).toBe("extracted");

        const view = await documents.get(id);
        expect(view).toMatchObject({
            status: "extracted",
            currentVersion: 1,
            progress: { pending: 5, gaps: 1, total: 6 },
        });
        const rent = view.values.find((v) => v.field === "average_rent_1br");
        expect(rent?.value).toEqual({ amount: "1985.00", currency: "USD" });
        const [start, end] = rent?.evidenceSpan ?? [0, 0];
        expect(view.parsedText?.slice(start, end)).toBe("one-bedroom unit reached $1,985 per month");
        expect(view.values.find((v) => v.field === "median_household_income")?.gap?.code).toBe("NOT_IN_DOCUMENT");

        const attempt = await db.extractionAttempt.findFirstOrThrow({ where: { version: { documentId: id } } });
        expect(attempt).toMatchObject({ attempt: 1, model: "fake-llm", outcome: "succeeded", inputTokens: 100 });
        expect(JSON.stringify(attempt.prompt)).toContain("<document>");
        expect(attempt.rawResponse).toHaveProperty("fields");
    });

    it("re-extraction carries reviews over where the evidence didn't change (invoice v1 -> v2)", async () => {
        const { id } = await uploadAndExtract("invoice", "invoice-001.pdf");
        // Review v1 like the LLD: four approvals, the vendor's casing corrected.
        for (const value of await db.extractedValue.findMany({ where: { version: { documentId: id } } })) {
            const correct = value.field === "vendor_name";
            await db.review.create({
                data: {
                    valueId: value.id,
                    action: correct ? "correct" : "approve",
                    correctedValue: correct ? "Meridian Office Supplies LLC" : undefined,
                    note: correct ? "Casing as registered" : null,
                },
            });
        }

        await documents.uploadVersion(id, fixture("invoice-001.v2.pdf"));
        expect(await extraction.process(await versionId(id, 2))).toBe("extracted");

        const v2 = await documents.get(id);
        expect(v2.progress).toEqual({
            version: 2,
            pending: 2,
            approved: 0,
            corrected: 0,
            carriedOver: 3,
            gaps: 0,
            total: 5,
        });
        const byField = Object.fromEntries(v2.values.map((v) => [v.field, v]));
        expect(byField.total_amount).toMatchObject({
            changeStatus: "changed",
            reviewState: "pending",
            value: { amount: "6126.45", currency: "USD" },
            previous: { version: 1, value: { amount: "5230.29", currency: "USD" }, review: { action: "approve" } },
        });
        expect(byField.due_date?.changeStatus).toBe("changed");
        expect(byField.vendor_name).toMatchObject({
            reviewState: "carried_over",
            effectiveValue: "Meridian Office Supplies LLC",
            latestReview: { action: "correct", note: "Casing as registered", carriedFromVersion: 1 },
        });

        // v1 is untouched and still readable.
        const v1 = await documents.get(id, 1);
        expect(v1.progress).toMatchObject({ approved: 4, corrected: 1 });
    });
});

describe("reviews made while a newer version is extracting", () => {
    it("are carried over when that version commits", async () => {
        const reviews = createReviewsService({ db });
        const { id } = await uploadAndExtract("invoice", "invoice-001.pdf");
        await documents.uploadVersion(id, fixture("invoice-001.v2.pdf"));

        // v2 is queued; the reviewer is still on v1 (the "v2 extracting…" banner) and corrects the vendor.
        const vendor = (await documents.get(id)).values.find((v) => v.field === "vendor_name");
        if (!vendor) throw new Error("vendor_name missing");
        await reviews.review(vendor.id, { action: "correct", value: "Meridian Office Supplies LLC" });

        expect(await extraction.process(await versionId(id, 2))).toBe("extracted");
        const v2vendor = (await documents.get(id)).values.find((v) => v.field === "vendor_name");
        expect(v2vendor).toMatchObject({ reviewState: "carried_over", effectiveValue: "Meridian Office Supplies LLC" });

        // Now v2 is current: v1 is read-only.
        await expect(reviews.review(vendor.id, { action: "approve" })).rejects.toMatchObject({
            code: "version_not_current",
        });
    });
});

describe("failure is a state", () => {
    it("records the error on the version and the attempt, and Retry runs it again", async () => {
        llm.respondWith(() => {
            throw new ExtractionFailure("llm_error", "Gemini request failed: UNAVAILABLE: high demand");
        });
        const { id, outcome } = await uploadAndExtract("lease", "lease-excerpt-001.pdf");
        expect(outcome).toBe("failed");
        const failed = await documents.get(id);
        expect(failed).toMatchObject({ status: "failed", attempts: 1, values: [] });
        expect(failed.error).toBe("llm_error: Gemini request failed: UNAVAILABLE: high demand");
        const attempt = await db.extractionAttempt.findFirstOrThrow({ where: { version: { documentId: id } } });
        expect(attempt.outcome).toBe("failed");

        llm.respondWith(correctAnswerFor);
        await documents.retry(id);
        expect(await extraction.process(await versionId(id, 1))).toBe("extracted");
        expect((await documents.get(id)).progress?.pending).toBe(5);
        // The text was parsed once and reused by the retry.
        expect(await db.extractionAttempt.count({ where: { version: { documentId: id } } })).toBe(2);
    });

    it("fails a PDF with no text instead of asking the model to guess", async () => {
        const blank = createTestWorker({ pdf: { extractText: async () => "  \n " } });
        const { id } = await blank.documents.upload({ type: "lease", ...fixture("lease-excerpt-001.pdf") });
        expect(await blank.extraction.process(await versionId(id, 1))).toBe("failed");
        expect((await blank.documents.get(id)).error).toBe("no_text: No extractable text (scanned PDF?)");
        expect(blank.llm.requests).toHaveLength(0);
        await blank.close();
    });

    it.each([
        ["encrypted_pdf", "secret.pdf", encryptedPdf(), "encrypted_pdf: The PDF is password-protected"],
        ["unreadable_pdf", "broken.pdf", corruptPdf(), "unreadable_pdf: The file starts like a PDF but can't be read"],
    ])("fails a PDF the parser can't open as %s, without calling the model", async (_code, fileName, bytes, error) => {
        const { id } = await documents.upload({ type: "invoice", fileName, bytes });
        expect(await extraction.process(await versionId(id, 1))).toBe("failed");
        expect((await documents.get(id)).error).toBe(error);
        expect(llm.requests).toHaveLength(0);
    });
});

describe("the same version never gets two sets of values", () => {
    it("lets only one of two workers claim it", async () => {
        const { id } = await documents.upload({ type: "lease", ...fixture("lease-excerpt-001.pdf") });
        const vid = await versionId(id, 1);
        const outcomes = await Promise.all([extraction.process(vid), extraction.process(vid)]);
        expect(outcomes.sort()).toEqual(["extracted", "skipped"]);
        expect(await db.extractedValue.count({ where: { versionId: vid } })).toBe(5);
    });

    it("drops a run's result when a newer upload superseded it mid-call", async () => {
        const { id } = await documents.upload({ type: "invoice", ...fixture("invoice-001.pdf") });
        const v1 = await versionId(id, 1);
        const hold = gate();
        llm.respondWith(async (request) => {
            await hold.wait;
            return correctAnswerFor(request);
        });
        const running = extraction.process(v1);
        await expect.poll(() => llm.requests.length).toBe(1); // the model is "thinking"

        await documents.uploadVersion(id, fixture("invoice-001.v2.pdf"));
        hold.open();
        expect(await running).toBe("discarded");
        expect(await db.extractedValue.count({ where: { versionId: v1 } })).toBe(0);
        const attempt = await db.extractionAttempt.findFirstOrThrow({ where: { versionId: v1 } });
        expect(attempt.outcome).toBe("discarded_superseded");

        llm.respondWith(correctAnswerFor);
        expect(await extraction.process(await versionId(id, 2))).toBe("extracted");
        expect((await documents.get(id)).progress?.pending).toBe(5); // compared against nothing: v1 never finished
    });
});

describe("reconciler", () => {
    it("recovers after a crash and an empty Redis: expired leases requeue, then everything queued is re-added", async () => {
        const crashed = await documents.upload({ type: "lease", ...fixture("lease-excerpt-001.pdf") });
        const exhausted = await documents.upload({ type: "invoice", ...fixture("invoice-001.pdf") });
        const neverEnqueued = await documents.upload({
            type: "market_report",
            ...fixture("market-report-excerpt-001.pdf"),
        });
        const crashedId = await versionId(crashed.id, 1);
        const exhaustedId = await versionId(exhausted.id, 1);
        // A worker died mid-run on two of them; the leases have run out.
        await db.documentVersion.update({
            where: { id: crashedId },
            data: { status: "extracting", attempts: 1, leaseUntil: new Date(Date.now() - 1000) },
        });
        await db.documentVersion.update({
            where: { id: exhaustedId },
            data: { status: "extracting", attempts: 3, leaseUntil: new Date(Date.now() - 1000) },
        });
        queue.enqueued.length = 0; // FLUSHALL: Redis knows about nothing

        const result = await createReconciler(extraction, queue, worker.logger).runOnce();
        expect(result).toMatchObject({ requeued: 1, gaveUp: 1 });
        expect(queue.enqueued.sort()).toEqual([crashedId, await versionId(neverEnqueued.id, 1)].sort());
        expect((await documents.get(exhausted.id)).error).toBe("gave up after 3 attempts");

        for (const vid of [...queue.enqueued]) await extraction.process(vid);
        expect((await documents.get(crashed.id)).status).toBe("extracted");
        expect((await documents.get(neverEnqueued.id)).status).toBe("extracted");
    });
});
