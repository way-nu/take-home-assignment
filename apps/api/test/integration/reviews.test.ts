import { MAX_CORRECTION_LENGTH } from "@app/contracts";
import { truncateAll } from "@app/db/testing";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, fixturePdf } from "./support";

const { app, db, container } = createTestApp();

beforeEach(async () => {
    await truncateAll(db);
});

afterAll(async () => {
    await container.close();
});

/** An extracted invoice v1: a total (money), a due date and a gap. Returns the document and value ids. */
async function extractedInvoice() {
    const { id } = (
        await request(app)
            .post("/documents")
            .field("type", "invoice")
            .attach("file", fixturePdf("invoice-001.pdf"), "invoice-001.pdf")
    ).body as { id: string };
    const version = await db.documentVersion.findFirstOrThrow({ where: { documentId: id } });
    await db.documentVersion.update({ where: { id: version.id }, data: { status: "extracted", parsedText: "text" } });
    await db.document.update({ where: { id }, data: { currentVersionId: version.id } });
    const make = (field: string, fieldType: "money" | "date", value?: object | string) =>
        db.extractedValue.create({
            data: {
                versionId: version.id,
                field,
                fieldType,
                value,
                changeStatus: "new",
                gapCode: value ? null : "NOT_IN_DOCUMENT",
            },
        });
    const total = await make("total_amount", "money", { amount: "5230.29", currency: "EUR" });
    const due = await make("due_date", "date", "2025-10-14");
    const gap = await make("issue_date", "date");
    return { id, total: total.id, due: due.id, gap: gap.id, versionId: version.id };
}

const review = (valueId: string, body: object) => request(app).post(`/values/${valueId}/review`).send(body);

describe("POST /values/:id/review", () => {
    it("approves, corrects with the type's normaliser, keeps the latest review, and updates progress", async () => {
        const doc = await extractedInvoice();

        const approved = await review(doc.due, { action: "approve" });
        expect(approved.status).toBe(201);
        expect(approved.body).toMatchObject({
            reviewState: "approved",
            review: { action: "approve", correctedValue: null },
        });

        // "1,990" has no currency: the extracted value's EUR is kept.
        const corrected = await review(doc.total, {
            action: "correct",
            value: "1,990",
            note: "  Credit note applied ",
        });
        expect(corrected.status).toBe(201);
        expect(corrected.body).toMatchObject({
            reviewState: "corrected",
            review: { correctedValue: { amount: "1990.00", currency: "EUR" }, note: "Credit note applied" },
        });

        // Confirming a gap counts as approved, not as a gap.
        expect((await review(doc.gap, { action: "approve" })).body.reviewState).toBe("approved");
        // Latest review wins: the due date gets corrected after its approval.
        await review(doc.due, { action: "correct", value: "November 13, 2025" });

        const view = await request(app).get(`/documents/${doc.id}`);
        const byField = Object.fromEntries(view.body.values.map((v: { field: string }) => [v.field, v]));
        expect(byField.due_date).toMatchObject({
            reviewState: "corrected",
            effectiveValue: "2025-11-13",
            value: "2025-10-14",
        });
        expect(view.body.progress).toMatchObject({ pending: 0, gaps: 0, approved: 1, corrected: 2, total: 3 });
        expect(await db.review.count()).toBe(4); // append-only
    });

    it("answers 404 / 422 / 409 for unknown values, bad input and older versions", async () => {
        const doc = await extractedInvoice();
        const results = [
            await review("00000000-0000-0000-0000-000000000000", { action: "approve" }),
            await review(doc.due, { action: "correct", value: "next Tuesday" }),
            await review(doc.due, { action: "correct", value: "   " }),
            await review(doc.due, { action: "reject" }),
            await review("not-a-uuid", { action: "approve" }),
            await review(doc.total, { action: "correct", value: "1".repeat(MAX_CORRECTION_LENGTH + 1) }),
        ];
        expect(results.map((r) => [r.status, r.body.error])).toEqual([
            [404, "value_not_found"],
            [422, "invalid_correction"],
            [422, "validation_failed"],
            [422, "validation_failed"],
            [404, "value_not_found"],
            [422, "validation_failed"],
        ]);

        // v2 finished extracting: v1's values are read-only now.
        await request(app)
            .post(`/documents/${doc.id}/versions`)
            .attach("file", fixturePdf("invoice-001.v2.pdf"), "invoice-001.v2.pdf");
        const v2 = await db.documentVersion.findFirstOrThrow({ where: { documentId: doc.id, version: 2 } });
        await db.documentVersion.update({ where: { id: v2.id }, data: { status: "extracted" } });
        await db.document.update({ where: { id: doc.id }, data: { currentVersionId: v2.id } });
        const stale = await review(doc.due, { action: "approve" });
        expect([stale.status, stale.body.error]).toEqual([409, "version_not_current"]);
    });
});
