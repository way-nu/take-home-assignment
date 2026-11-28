import type { DbClient, Prisma } from "@app/db";

const VALUE_FOR_REVIEW = {
    id: true,
    fieldType: true,
    value: true,
    version: {
        select: { id: true, version: true, documentId: true, document: { select: { currentVersionId: true } } },
    },
} satisfies Prisma.ExtractedValueSelect;

export type ValueForReview = Prisma.ExtractedValueGetPayload<{ select: typeof VALUE_FOR_REVIEW }>;

export const reviewsRepository = {
    findValue(db: DbClient, id: string): Promise<ValueForReview | null> {
        return db.extractedValue.findUnique({ where: { id }, select: VALUE_FOR_REVIEW });
    },

    /** Same lock as uploads and the worker's commit: a review and a commit never interleave. */
    async lockDocument(tx: DbClient, documentId: string): Promise<void> {
        await tx.$queryRaw`SELECT id FROM document WHERE id = ${documentId} FOR UPDATE`;
    },

    /** Append-only: the latest review wins, earlier ones stay as history. */
    insertReview(
        tx: DbClient,
        data: {
            valueId: string;
            action: "approve" | "correct";
            correctedValue: Prisma.InputJsonValue | null;
            note: string | null;
            actorId: string;
        },
    ) {
        return tx.review.create({
            data: {
                valueId: data.valueId,
                action: data.action,
                correctedValue: data.correctedValue ?? undefined,
                note: data.note,
                createdBy: data.actorId,
                updatedBy: data.actorId,
            },
            select: {
                id: true,
                action: true,
                correctedValue: true,
                note: true,
                carriedFromReviewId: true,
                createdAt: true,
            },
        });
    },
};
