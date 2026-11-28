import { normaliseValue, type ReviewRequest, type ReviewResponse } from "@app/contracts";
import type { Db } from "@app/db";
import { type Actor, SYSTEM_ACTOR } from "../../shared/actor";
import { invalidCorrection, valueNotFound, versionNotCurrent } from "./errors";
import { reviewStateOf, toReview } from "./mappers";
import { reviewsRepository as repo } from "./repository";

export interface ReviewsServiceDeps {
    db: Db;
}

export interface ReviewsService {
    review(valueId: string, body: ReviewRequest, actor?: Actor): Promise<ReviewResponse>;
}

/** Corrections keep the extracted value's currency unless the reviewer types another one. */
function defaultCurrencyOf(value: unknown): string {
    if (value && typeof value === "object" && "currency" in value && typeof value.currency === "string") {
        return value.currency;
    }
    return "USD";
}

export function createReviewsService({ db }: ReviewsServiceDeps): ReviewsService {
    return {
        /**
         * Approve (for a gap: confirmed not in the document) or correct (a person's value, normalised exactly like
         * LLM output). Only the current version takes reviews; the check runs under the document lock, so a review
         * racing a newer version's commit either lands first and is carried over, or gets version_not_current.
         */
        async review(valueId, body, actor = SYSTEM_ACTOR) {
            const found = await repo.findValue(db, valueId);
            if (!found) throw valueNotFound(valueId);

            let correctedValue = null;
            if (body.action === "correct") {
                const normalised = normaliseValue(found.fieldType, body.value, {
                    defaultCurrency: defaultCurrencyOf(found.value),
                });
                if (!normalised.ok) throw invalidCorrection(found.fieldType, normalised.reason);
                correctedValue = normalised.value;
            }

            const row = await db.$transaction(async (tx) => {
                await repo.lockDocument(tx, found.version.documentId);
                const value = await repo.findValue(tx, valueId);
                if (!value) throw valueNotFound(valueId);
                if (value.version.document.currentVersionId !== value.version.id) {
                    throw versionNotCurrent(value.version.version);
                }
                return repo.insertReview(tx, {
                    valueId,
                    action: body.action,
                    correctedValue,
                    note: body.action === "correct" ? (body.note ?? null) : null,
                    actorId: actor.id,
                });
            });
            return { review: toReview(row, null), reviewState: reviewStateOf(row) };
        },
    };
}
