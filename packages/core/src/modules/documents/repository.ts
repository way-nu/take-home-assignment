import type { DbClient, DocType, Prisma } from "@app/db";

// Nested relation reads aren't covered by the soft-delete extension (it only sees top-level queries), so every
// nested select below filters deletedAt itself.
const LIVE = { deletedAt: null } as const;

const VERSION_SUMMARY = {
    id: true,
    documentId: true,
    version: true,
    status: true,
    fileName: true,
    attempts: true,
    error: true,
    createdAt: true,
    updatedAt: true,
    extractedAt: true,
} satisfies Prisma.DocumentVersionSelect;

export type VersionRow = Prisma.DocumentVersionGetPayload<{ select: typeof VERSION_SUMMARY }>;

const DOCUMENT = {
    id: true,
    type: true,
    title: true,
    currentVersionId: true,
    createdAt: true,
    versions: { where: LIVE, select: VERSION_SUMMARY, orderBy: { version: "asc" } },
} satisfies Prisma.DocumentSelect;

export type DocumentRow = Prisma.DocumentGetPayload<{ select: typeof DOCUMENT }>;

const LATEST_REVIEW = {
    where: LIVE,
    orderBy: { createdAt: "desc" },
    take: 1,
    select: {
        id: true,
        action: true,
        correctedValue: true,
        note: true,
        carriedFromReviewId: true,
        createdAt: true,
    },
} satisfies Prisma.ExtractedValue$reviewsArgs;

const VALUE = {
    id: true,
    versionId: true,
    field: true,
    fieldType: true,
    value: true,
    evidence: true,
    evidenceStart: true,
    evidenceEnd: true,
    gapCode: true,
    gapReason: true,
    changeStatus: true,
    previousValueId: true,
    reviews: LATEST_REVIEW,
} satisfies Prisma.ExtractedValueSelect;

export type ValueRow = Prisma.ExtractedValueGetPayload<{ select: typeof VALUE }>;
export type ReviewRow = ValueRow["reviews"][number];

const PREVIOUS_VALUE = {
    ...VALUE,
    version: { select: { version: true } },
} satisfies Prisma.ExtractedValueSelect;

export type PreviousValueRow = Prisma.ExtractedValueGetPayload<{ select: typeof PREVIOUS_VALUE }>;

export interface NewVersion {
    documentId: string;
    version: number;
    fileName: string;
    pdf: Uint8Array<ArrayBuffer>;
    sha256: string;
    actorId: string;
}

export const documentsRepository = {
    listDocuments(db: DbClient): Promise<DocumentRow[]> {
        return db.document.findMany({ select: DOCUMENT, orderBy: { createdAt: "desc" } });
    },

    findDocument(db: DbClient, id: string): Promise<DocumentRow | null> {
        return db.document.findUnique({ where: { id }, select: DOCUMENT });
    },

    /** Values of the given versions, each with its latest review. */
    findValues(db: DbClient, versionIds: readonly string[]): Promise<ValueRow[]> {
        if (versionIds.length === 0) return Promise.resolve([]);
        return db.extractedValue.findMany({
            where: { versionId: { in: [...versionIds] } },
            select: VALUE,
            orderBy: { createdAt: "asc" },
        });
    },

    /** Baseline values a changed value points at, with their version number and latest review. */
    findPreviousValues(db: DbClient, ids: readonly string[]): Promise<PreviousValueRow[]> {
        if (ids.length === 0) return Promise.resolve([]);
        return db.extractedValue.findMany({ where: { id: { in: [...ids] } }, select: PREVIOUS_VALUE });
    },

    /** For carried-over reviews: which version the original review was made on. */
    async findReviewVersions(db: DbClient, reviewIds: readonly string[]): Promise<Map<string, number>> {
        if (reviewIds.length === 0) return new Map();
        const rows = await db.review.findMany({
            where: { id: { in: [...reviewIds] } },
            select: { id: true, value: { select: { version: { select: { version: true } } } } },
        });
        return new Map(rows.map((r) => [r.id, r.value.version.version]));
    },

    async findParsedText(db: DbClient, versionId: string): Promise<string | null> {
        const row = await db.documentVersion.findUnique({ where: { id: versionId }, select: { parsedText: true } });
        return row?.parsedText ?? null;
    },

    async documentExists(db: DbClient, id: string): Promise<boolean> {
        return (await db.document.count({ where: { id } })) > 0;
    },

    /** Row lock that serialises uploads, retries and the worker's commit for one document. */
    async lockDocument(tx: DbClient, id: string): Promise<boolean> {
        const rows = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM document WHERE id = ${id} AND deleted_at IS NULL FOR UPDATE`;
        return rows.length > 0;
    },

    createDocument(tx: DbClient, data: { id: string; type: DocType; title: string; actorId: string }) {
        return tx.document.create({
            data: { id: data.id, type: data.type, title: data.title, createdBy: data.actorId, updatedBy: data.actorId },
            select: { id: true },
        });
    },

    createVersion(tx: DbClient, data: NewVersion): Promise<VersionRow> {
        return tx.documentVersion.create({
            data: {
                documentId: data.documentId,
                version: data.version,
                fileName: data.fileName,
                pdf: data.pdf,
                sha256: data.sha256,
                createdBy: data.actorId,
                updatedBy: data.actorId,
            },
            select: VERSION_SUMMARY,
        });
    },

    /** Marks the document's queued/extracting versions superseded; returns their numbers. */
    async supersedeInFlight(tx: DbClient, documentId: string, actorId: string): Promise<number[]> {
        const rows = await tx.$queryRaw<{ version: number }[]>`
            UPDATE document_version
               SET status = 'superseded', lease_until = NULL, updated_by = ${actorId}::uuid
             WHERE document_id = ${documentId}
               AND status IN ('queued', 'extracting')
               AND deleted_at IS NULL
         RETURNING version`;
        return rows.map((r) => r.version).sort((a, b) => a - b);
    },

    /**
     * A failed version back to queued. `attempts` is never reset: it's the fencing token and the attempt rows' number,
     * so it only ever goes up (a reset would let a stale run's token match the new run's).
     */
    requeue(tx: DbClient, versionId: string, actorId: string) {
        return tx.documentVersion.update({
            where: { id: versionId },
            data: { status: "queued", error: null, leaseUntil: null, updatedBy: actorId },
            select: { id: true },
        });
    },
};
