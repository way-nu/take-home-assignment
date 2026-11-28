import { truncateAll } from "@app/db/testing";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, fixturePdf } from "./support";

const { app, db, queue, container } = createTestApp();

beforeEach(async () => {
    await truncateAll(db);
    queue.enqueued.length = 0;
});

afterAll(async () => {
    await container.close();
});

function upload(type: string, file: Buffer, name = "invoice-001.pdf") {
    return request(app).post("/documents").field("type", type).attach("file", file, name);
}

function uploadVersion(id: string, file: Buffer, name = "invoice-001.v2.pdf") {
    return request(app).post(`/documents/${id}/versions`).attach("file", file, name);
}

async function setStatus(documentId: string, version: number, status: "failed" | "extracting" | "extracted") {
    await db.documentVersion.updateMany({ where: { documentId, version }, data: { status } });
}

describe("upload", () => {
    it("stores the PDF as a queued version, enqueues it after commit, and lists it", async () => {
        const res = await upload("invoice", fixturePdf("invoice-001.pdf"));
        expect(res.status).toBe(202);
        expect(res.body).toMatchObject({ version: 1, status: "queued" });
        const { id } = res.body as { id: string };

        const stored = await db.documentVersion.findFirstOrThrow({ where: { documentId: id } });
        expect(stored).toMatchObject({ status: "queued", fileName: "invoice-001.pdf", attempts: 0 });
        expect(stored.pdf.byteLength).toBe(fixturePdf("invoice-001.pdf").byteLength);
        expect(queue.enqueued).toEqual([stored.id]);

        const list = await request(app).get("/documents");
        expect(list.status).toBe(200);
        expect(list.body).toEqual([
            expect.objectContaining({
                id,
                type: "invoice",
                title: "invoice 001",
                currentVersion: null,
                progress: null,
                latest: expect.objectContaining({ version: 1, status: "queued" }),
            }),
        ]);

        const view = await request(app).get(`/documents/${id}`);
        expect(view.body).toMatchObject({ version: 1, status: "queued", values: [], parsedText: null });
    });

    it("rejects what isn't a PDF, files over 10 MB and incomplete forms", async () => {
        const notPdf = await upload("invoice", Buffer.from("hello, not a pdf"), "fake.pdf");
        expect(notPdf.status).toBe(415);
        expect(notPdf.body.error).toBe("not_a_pdf");

        const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(10 * 1024 * 1024)]);
        const tooLarge = await upload("invoice", big);
        expect(tooLarge.status).toBe(413);
        expect(tooLarge.body.error).toBe("file_too_large");

        const badType = await upload("receipt", fixturePdf("invoice-001.pdf"));
        const noFile = await request(app).post("/documents").field("type", "invoice");
        expect([badType.status, noFile.status]).toEqual([422, 422]);
        expect(badType.body.error).toBe("validation_failed");

        expect(await db.document.count()).toBe(0);
        expect(queue.enqueued).toEqual([]);
    });

    it("still answers 202 when Redis is down: the row is queued for the reconciler", async () => {
        queue.failNext();
        const res = await upload("lease", fixturePdf("lease-excerpt-001.pdf"), "lease-excerpt-001.pdf");
        expect(res.status).toBe(202);
        const version = await db.documentVersion.findFirstOrThrow({ where: { documentId: res.body.id } });
        expect(version.status).toBe("queued");
        expect(queue.enqueued).toEqual([]);
    });
});

describe("file names", () => {
    it("keeps a non-ASCII file name intact (UTF-8, not latin1)", async () => {
        const name = "फ़ाइल 📄.pdf";
        const res = await upload("invoice", fixturePdf("invoice-001.pdf"), name);
        expect(res.status).toBe(202);
        const { id } = res.body as { id: string };
        const stored = await db.documentVersion.findFirstOrThrow({ where: { documentId: id } });
        expect(stored.fileName).toBe(name);
        expect((await request(app).get(`/documents/${id}`)).body.title).toBe("फ़ाइल 📄");
    });
});

describe("new versions", () => {
    it("answers 404 for an unknown document before looking at the file", async () => {
        const results = await Promise.all([
            uploadVersion("doc-missing", Buffer.from("not a pdf"), "notes.pdf"),
            uploadVersion("doc-missing", fixturePdf("invoice-001.v2.pdf")),
            uploadVersion("%00", fixturePdf("invoice-001.v2.pdf")),
        ]);
        expect(results.map((r) => [r.status, r.body.error])).toEqual([
            [404, "document_not_found"],
            [404, "document_not_found"],
            [404, "document_not_found"],
        ]);
    });

    it("supersedes whatever is still in flight, and only the newest is enqueued", async () => {
        const { id } = (await upload("invoice", fixturePdf("invoice-001.pdf"))).body as { id: string };

        const v2 = await uploadVersion(id, fixturePdf("invoice-001.v2.pdf"));
        expect(v2.status).toBe(202);
        expect(v2.body).toEqual({ id, version: 2, status: "queued", supersededVersions: [1] });

        await setStatus(id, 2, "extracting");
        const v3 = await uploadVersion(id, fixturePdf("invoice-001.v2.pdf"));
        expect(v3.body).toMatchObject({ version: 3, supersededVersions: [2] });

        const versions = await request(app).get(`/documents/${id}/versions`);
        expect(versions.body.map((v: { version: number; status: string }) => [v.version, v.status])).toEqual([
            [3, "queued"],
            [2, "superseded"],
            [1, "superseded"],
        ]);
        expect(queue.enqueued).toHaveLength(3);

        const missing = await uploadVersion("no-such-doc", fixturePdf("invoice-001.v2.pdf"));
        expect(missing.status).toBe(404);
        expect(missing.body.error).toBe("document_not_found");
    });

    it("leaves an extracted version alone and keeps it current while the new one runs", async () => {
        const { id } = (await upload("invoice", fixturePdf("invoice-001.pdf"))).body as { id: string };
        await setStatus(id, 1, "extracted");
        const v1 = await db.documentVersion.findFirstOrThrow({ where: { documentId: id, version: 1 } });
        await db.document.update({ where: { id }, data: { currentVersionId: v1.id } });

        const v2 = await uploadVersion(id, fixturePdf("invoice-001.v2.pdf"));
        expect(v2.body.supersededVersions).toEqual([]);

        const view = await request(app).get(`/documents/${id}`);
        expect(view.body).toMatchObject({ version: 1, currentVersion: 1, latest: { version: 2, status: "queued" } });
    });
});

describe("retry", () => {
    it("requeues only a failed latest version, keeping its attempt count (the fencing token only goes up)", async () => {
        const { id } = (await upload("lease", fixturePdf("lease-excerpt-001.pdf"))).body as { id: string };

        const early = await request(app).post(`/documents/${id}/retry`);
        expect(early.status).toBe(409);
        expect(early.body.error).toBe("not_retryable");

        await db.documentVersion.updateMany({
            where: { documentId: id },
            data: { status: "failed", attempts: 3, error: "gave up after 3 attempts" },
        });
        const res = await request(app).post(`/documents/${id}/retry`);
        expect(res.status).toBe(202);
        const version = await db.documentVersion.findFirstOrThrow({ where: { documentId: id } });
        expect(version).toMatchObject({ status: "queued", attempts: 3, error: null });
        expect(queue.enqueued).toEqual([version.id]);
    });

    it("lets exactly one of two simultaneous retries through", async () => {
        const { id } = (await upload("lease", fixturePdf("lease-excerpt-001.pdf"))).body as { id: string };
        await setStatus(id, 1, "failed");
        const results = await Promise.all([
            request(app).post(`/documents/${id}/retry`),
            request(app).post(`/documents/${id}/retry`),
        ]);
        expect(results.map((r) => r.status).sort()).toEqual([202, 409]);
    });
});

describe("reading an extracted document", () => {
    /** Invoice v1 reviewed, v2 extracted with one changed and one carried-over value, plus a gap. */
    async function seedExtracted() {
        const { id } = (await upload("invoice", fixturePdf("invoice-001.pdf"))).body as { id: string };
        await uploadVersion(id, fixturePdf("invoice-001.v2.pdf"));
        const [v1, v2] = await db.documentVersion.findMany({ where: { documentId: id }, orderBy: { version: "asc" } });
        if (!v1 || !v2) throw new Error("versions missing");
        const text = "Total Due: $6,126.45\nInvoice Number: INV-2025-0847";
        await db.documentVersion.update({ where: { id: v1.id }, data: { status: "extracted", parsedText: "v1 text" } });
        await db.documentVersion.update({ where: { id: v2.id }, data: { status: "extracted", parsedText: text } });
        await db.document.update({ where: { id }, data: { currentVersionId: v2.id } });

        const oldTotal = await db.extractedValue.create({
            data: {
                versionId: v1.id,
                field: "total_amount",
                fieldType: "money",
                value: { amount: "5230.29", currency: "USD" },
                evidence: "Total Due: $5,230.29",
                changeStatus: "new",
            },
        });
        const oldNumber = await db.extractedValue.create({
            data: {
                versionId: v1.id,
                field: "invoice_number",
                fieldType: "string",
                value: "INV-2025-0847",
                changeStatus: "new",
            },
        });
        await db.review.create({ data: { valueId: oldTotal.id, action: "approve" } });
        const originalReview = await db.review.create({ data: { valueId: oldNumber.id, action: "approve" } });

        await db.extractedValue.create({
            data: {
                versionId: v2.id,
                field: "total_amount",
                fieldType: "money",
                value: { amount: "6126.45", currency: "USD" },
                evidence: "Total Due: $6,126.45",
                evidenceStart: 0,
                evidenceEnd: 20,
                changeStatus: "changed",
                previousValueId: oldTotal.id,
            },
        });
        const number = await db.extractedValue.create({
            data: {
                versionId: v2.id,
                field: "invoice_number",
                fieldType: "string",
                value: "INV-2025-0847",
                changeStatus: "unchanged",
            },
        });
        await db.review.create({
            data: { valueId: number.id, action: "approve", carriedFromReviewId: originalReview.id },
        });
        await db.extractedValue.create({
            data: {
                versionId: v2.id,
                field: "due_date",
                fieldType: "date",
                gapCode: "NOT_IN_DOCUMENT",
                gapReason: "No due date stated.",
                changeStatus: "changed",
            },
        });
        return id;
    }

    it("returns values in field order with review state, previous value, carry-over source and the highlight span", async () => {
        const id = await seedExtracted();
        const res = await request(app).get(`/documents/${id}`);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
            version: 2,
            currentVersion: 2,
            status: "extracted",
            parsedText: "Total Due: $6,126.45\nInvoice Number: INV-2025-0847",
            progress: { version: 2, pending: 1, gaps: 1, carriedOver: 1, approved: 0, total: 3 },
        });
        const byField = Object.fromEntries(res.body.values.map((v: { field: string }) => [v.field, v]));
        expect(res.body.values.map((v: { field: string }) => v.field)).toEqual([
            "invoice_number",
            "due_date",
            "total_amount",
        ]);
        expect(byField.total_amount).toMatchObject({
            reviewState: "pending",
            evidenceSpan: [0, 20],
            previous: { version: 1, value: { amount: "5230.29", currency: "USD" }, review: { action: "approve" } },
        });
        expect(byField.invoice_number).toMatchObject({
            reviewState: "carried_over",
            latestReview: { action: "approve", carriedFromVersion: 1 },
        });
        expect(byField.due_date).toMatchObject({ value: null, gap: { code: "NOT_IN_DOCUMENT" } });

        const list = await request(app).get("/documents");
        expect(list.body[0]).toMatchObject({ currentVersion: 2, progress: { pending: 1, gaps: 1 } });

        const v1 = await request(app).get(`/documents/${id}?version=1`);
        expect(v1.body).toMatchObject({
            version: 1,
            currentVersion: 2,
            parsedText: "v1 text",
            progress: { approved: 2 },
        });

        const progress = await request(app).get(`/documents/${id}/progress`);
        expect(progress.body).toEqual({
            version: 2,
            pending: 1,
            approved: 0,
            corrected: 0,
            carriedOver: 1,
            gaps: 1,
            total: 3,
        });
    });

    it("answers 404 for an unknown document or version and 422 for a bad version", async () => {
        const id = await seedExtracted();
        const results = await Promise.all([
            request(app).get("/documents/nope"),
            request(app).get(`/documents/${id}?version=9`),
            request(app).get(`/documents/${id}?version=abc`),
            request(app).get("/documents/%00"),
            request(app).get(`/documents/${"x".repeat(101)}`),
            request(app).get("/documents/%E2%9C%93/progress"),
            request(app).post("/documents/%00/retry"),
        ]);
        expect(results.map((r) => [r.status, r.body.error])).toEqual([
            [404, "document_not_found"],
            [404, "document_not_found"],
            [422, "validation_failed"],
            [404, "document_not_found"],
            [404, "document_not_found"],
            [404, "document_not_found"],
            [404, "document_not_found"],
        ]);
    });
});
