import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../../src/client";
import { seed } from "../../src/seed";
import { TEST_DATABASE_URL, truncateAll } from "../../src/testing";

const db = createDb(TEST_DATABASE_URL);
const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000000";

async function makeVersion(documentId: string, version: number) {
    return db.documentVersion.create({
        data: { documentId, version, fileName: "x.pdf", pdf: new Uint8Array([37, 80, 68, 70]), sha256: "x" },
    });
}

beforeEach(async () => {
    await truncateAll(db);
});

afterAll(async () => {
    await db.$disconnect();
});

describe("schema", () => {
    it("fills the audit columns with the system user and timestamps", async () => {
        const doc = await db.document.create({ data: { id: "doc-1", type: "invoice", title: "T" } });
        expect(doc).toMatchObject({ createdBy: SYSTEM_USER_ID, updatedBy: SYSTEM_USER_ID, deletedAt: null });
        expect(doc.createdAt).toBeInstanceOf(Date);
    });

    it("allows one live version per number, and a re-insert after a soft delete", async () => {
        await db.document.create({ data: { id: "doc-1", type: "invoice" } });
        const first = await makeVersion("doc-1", 1);
        await expect(makeVersion("doc-1", 1)).rejects.toThrow();

        await db.documentVersion.update({
            where: { id: first.id },
            data: { deletedAt: new Date(), deletedBy: SYSTEM_USER_ID },
        });
        await expect(makeVersion("doc-1", 1)).resolves.toMatchObject({ version: 1 });
    });

    it("allows one value per field per version", async () => {
        await db.document.create({ data: { id: "doc-1", type: "invoice" } });
        const version = await makeVersion("doc-1", 1);
        const value = {
            versionId: version.id,
            field: "total_amount",
            fieldType: "money",
            changeStatus: "new",
        } as const;
        await db.extractedValue.create({ data: value });
        await expect(db.extractedValue.create({ data: value })).rejects.toThrow();
    });

    it("bumps updated_at on raw SQL updates through the trigger", async () => {
        const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        // Inserts don't fire the trigger, so the row really starts an hour old.
        await db.document.create({ data: { id: "doc-1", type: "invoice", updatedAt: anHourAgo } });
        await db.$executeRaw`UPDATE document SET title = 'raw', updated_by = ${SYSTEM_USER_ID}::uuid WHERE id = 'doc-1'`;
        const after = await db.document.findUniqueOrThrow({ where: { id: "doc-1" } });
        expect(after.title).toBe("raw");
        expect(Date.now() - after.updatedAt.getTime()).toBeLessThan(60_000);
    });
});

describe("soft delete filter", () => {
    it("hides deleted rows from reads unless the caller asks about deletedAt", async () => {
        await db.document.create({ data: { id: "doc-live", type: "lease" } });
        await db.document.create({
            data: { id: "doc-gone", type: "lease", deletedAt: new Date(), deletedBy: SYSTEM_USER_ID },
        });

        expect((await db.document.findMany()).map((d) => d.id)).toEqual(["doc-live"]);
        expect(await db.document.count()).toBe(1);
        expect(await db.document.findUnique({ where: { id: "doc-gone" } })).toBeNull();
        expect(await db.document.findFirst({ where: { type: "lease", id: "doc-gone" } })).toBeNull();

        // Explicit opt-out: filtering on deletedAt yourself.
        const deleted = await db.document.findMany({ where: { deletedAt: { not: null } } });
        expect(deleted.map((d) => d.id)).toEqual(["doc-gone"]);
    });
});

describe("seed", () => {
    it("creates v1 of each fixture as queued, and is idempotent", async () => {
        expect(await seed(db)).toEqual({ documentsCreated: 3, versionsCreated: 3 });
        expect(await seed(db)).toEqual({ documentsCreated: 0, versionsCreated: 0 });

        const versions = await db.documentVersion.findMany({
            select: { documentId: true, version: true, status: true, fileName: true, sha256: true },
            orderBy: { documentId: "asc" },
        });
        expect(versions.map((v) => [v.documentId, v.version, v.status, v.fileName])).toEqual([
            ["doc-invoice-001", 1, "queued", "invoice-001.pdf"],
            ["doc-lease-001", 1, "queued", "lease-excerpt-001.pdf"],
            ["doc-report-001", 1, "queued", "market-report-excerpt-001.pdf"],
        ]);
        expect(versions.every((v) => /^[0-9a-f]{64}$/.test(v.sha256))).toBe(true);
    });
});
