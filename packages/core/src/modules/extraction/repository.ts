import type { DbClient, DocType, FieldType, Prisma } from "@app/db";

/** The claim's result. `attempts` is this run's fencing token: every later write checks it. */
export interface Claim {
    attempts: number;
    documentId: string;
    version: number;
    type: DocType;
    parsedText: string | null;
}

export interface NewValue {
    id: string;
    versionId: string;
    field: string;
    fieldType: FieldType;
    value: Prisma.InputJsonValue | null;
    evidence: string | null;
    evidenceStart: number | null;
    evidenceEnd: number | null;
    gapCode: string | null;
    gapReason: string | null;
    changeStatus: "new" | "unchanged" | "changed";
    previousValueId: string | null;
    actorId: string;
}

export interface CarriedReview {
    valueId: string;
    action: "approve" | "correct";
    correctedValue: Prisma.JsonValue;
    note: string | null;
    carriedFromReviewId: string;
    actorId: string;
}

const LIVE = { deletedAt: null } as const;

export const extractionRepository = {
    /** queued -> extracting, attempts + 1, lease set. Null when someone else has it or it was superseded. */
    async claim(db: DbClient, versionId: string, leaseSeconds: number, actorId: string): Promise<Claim | null> {
        const rows = await db.$queryRaw<{ attempts: number; document_id: string; version: number }[]>`
            UPDATE document_version
               SET status = 'extracting', attempts = attempts + 1, error = NULL, updated_by = ${actorId}::uuid,
                   lease_until = now() + make_interval(secs => ${leaseSeconds})
             WHERE id = ${versionId}::uuid AND status = 'queued' AND deleted_at IS NULL
         RETURNING attempts, document_id, version`;
        const row = rows[0];
        if (!row) return null;
        const version = await db.documentVersion.findUniqueOrThrow({
            where: { id: versionId },
            select: { parsedText: true, document: { select: { type: true } } },
        });
        return {
            attempts: row.attempts,
            documentId: row.document_id,
            version: row.version,
            type: version.document.type,
            parsedText: version.parsedText,
        };
    },

    /** The bytes, read only when the text hasn't been parsed yet. */
    async loadPdf(db: DbClient, versionId: string): Promise<Uint8Array> {
        const row = await db.documentVersion.findUniqueOrThrow({ where: { id: versionId }, select: { pdf: true } });
        return row.pdf;
    },

    /** Stored once: every evidence check (now and on retries) uses exactly this text. */
    async saveParsedText(db: DbClient, versionId: string, token: number, text: string, actorId: string) {
        await db.$executeRaw`
            UPDATE document_version SET parsed_text = ${text}, updated_by = ${actorId}::uuid
             WHERE id = ${versionId}::uuid AND status = 'extracting' AND attempts = ${token} AND parsed_text IS NULL`;
    },

    async extendLease(db: DbClient, versionId: string, token: number, leaseSeconds: number): Promise<boolean> {
        const updated = await db.$executeRaw`
            UPDATE document_version SET lease_until = now() + make_interval(secs => ${leaseSeconds})
             WHERE id = ${versionId}::uuid AND status = 'extracting' AND attempts = ${token}`;
        return updated > 0;
    },

    /** Fenced: a superseded or stale run can't mark the version failed. */
    async markFailed(db: DbClient, versionId: string, token: number, error: string, actorId: string) {
        const updated = await db.$executeRaw`
            UPDATE document_version
               SET status = 'failed', error = ${error}, lease_until = NULL, updated_by = ${actorId}::uuid
             WHERE id = ${versionId}::uuid AND status = 'extracting' AND attempts = ${token}`;
        return updated > 0;
    },

    async currentStatus(db: DbClient, versionId: string) {
        const row = await db.documentVersion.findUnique({ where: { id: versionId }, select: { status: true } });
        return row?.status ?? null;
    },

    async createAttempt(db: DbClient, data: { versionId: string; attempt: number; model: string; actorId: string }) {
        const row = await db.extractionAttempt.create({
            data: {
                versionId: data.versionId,
                attempt: data.attempt,
                model: data.model,
                prompt: {},
                createdBy: data.actorId,
                updatedBy: data.actorId,
            },
            select: { id: true },
        });
        return row.id;
    },

    async updateAttempt(db: DbClient, id: string, data: Prisma.ExtractionAttemptUpdateInput) {
        await db.extractionAttempt.update({ where: { id }, data });
    },

    // ---- commit (inside one transaction) ----

    /** Lines the commit up with uploads, retries and reviews of the same document. */
    async lockDocument(tx: DbClient, documentId: string): Promise<void> {
        await tx.$queryRaw`SELECT id FROM document WHERE id = ${documentId} FOR UPDATE`;
    },

    /** The fencing check. False: superseded or stale, so nothing of this run may be written. */
    async markExtracted(tx: DbClient, versionId: string, token: number, actorId: string): Promise<boolean> {
        const updated = await tx.$executeRaw`
            UPDATE document_version
               SET status = 'extracted', extracted_at = now(), lease_until = NULL, updated_by = ${actorId}::uuid
             WHERE id = ${versionId}::uuid AND status = 'extracting' AND attempts = ${token}`;
        return updated > 0;
    },

    /** Latest extracted version before this one: superseded and failed versions are skipped. */
    findBaseline(tx: DbClient, documentId: string, version: number) {
        return tx.documentVersion.findFirst({
            where: { documentId, status: "extracted", version: { lt: version } },
            orderBy: { version: "desc" },
            select: { id: true, version: true },
        });
    },

    findValuesWithLatestReview(tx: DbClient, versionId: string) {
        return tx.extractedValue.findMany({
            where: { versionId },
            select: {
                id: true,
                field: true,
                value: true,
                evidence: true,
                reviews: {
                    where: LIVE,
                    orderBy: { createdAt: "desc" },
                    take: 1,
                    select: { id: true, action: true, correctedValue: true, note: true },
                },
            },
        });
    },

    /** ON CONFLICT DO NOTHING on (version_id, field): a second run can never duplicate values. */
    async insertValues(tx: DbClient, values: readonly NewValue[]) {
        await tx.extractedValue.createMany({
            data: values.map(({ actorId, value, ...rest }) => ({
                ...rest,
                value: value === null ? undefined : value,
                createdBy: actorId,
                updatedBy: actorId,
            })),
            skipDuplicates: true,
        });
    },

    async insertReviews(tx: DbClient, reviews: readonly CarriedReview[]) {
        if (reviews.length === 0) return;
        await tx.review.createMany({
            data: reviews.map(({ actorId, correctedValue, ...rest }) => ({
                ...rest,
                correctedValue: correctedValue === null ? undefined : (correctedValue as Prisma.InputJsonValue),
                createdBy: actorId,
                updatedBy: actorId,
            })),
        });
    },

    async setCurrentVersion(tx: DbClient, documentId: string, versionId: string, actorId: string) {
        await tx.document.update({
            where: { id: documentId },
            data: { currentVersionId: versionId, updatedBy: actorId },
        });
    },

    // ---- reconciler ----

    /** Expired leases go back to queued, or to failed once they've used up their attempts. */
    async expireLeases(db: DbClient, maxAttempts: number, actorId: string) {
        return db.$queryRaw<{ id: string; status: "queued" | "failed" }[]>`
            UPDATE document_version
               SET status = CASE WHEN attempts >= ${maxAttempts} THEN 'failed'::version_status ELSE 'queued'::version_status END,
                   error = CASE WHEN attempts >= ${maxAttempts} THEN 'gave up after ' || attempts || ' attempts' END,
                   lease_until = NULL,
                   updated_by = ${actorId}::uuid
             WHERE status = 'extracting' AND lease_until < now() AND deleted_at IS NULL
         RETURNING id, status::text AS status`;
    },

    async listQueued(db: DbClient): Promise<string[]> {
        const rows = await db.documentVersion.findMany({
            where: { status: "queued" },
            select: { id: true },
            orderBy: { createdAt: "asc" },
        });
        return rows.map((r) => r.id);
    },
};
