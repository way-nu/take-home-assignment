import { FieldValueSchema, type Review, type ReviewAction, type ReviewState } from "@app/contracts";

export interface ReviewRecord {
    id: string;
    action: ReviewAction;
    correctedValue: unknown;
    note: string | null;
    carriedFromReviewId: string | null;
    createdAt: Date;
}

/** From a value's latest review: none -> pending (gaps too), copied forward -> carried_over, else the action. */
export function reviewStateOf(review: Pick<ReviewRecord, "action" | "carriedFromReviewId"> | undefined): ReviewState {
    if (!review) return "pending";
    if (review.carriedFromReviewId) return "carried_over";
    return review.action === "approve" ? "approved" : "corrected";
}

export function toReview(row: ReviewRecord, carriedFromVersion: number | null): Review {
    return {
        id: row.id,
        action: row.action,
        correctedValue:
            row.correctedValue === null || row.correctedValue === undefined
                ? null
                : FieldValueSchema.parse(row.correctedValue),
        note: row.note,
        carriedFromVersion,
        createdAt: row.createdAt.toISOString(),
    };
}
