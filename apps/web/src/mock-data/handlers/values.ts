import { ERROR_STATUS, type ErrorCode, normaliseValue, ReviewResponseSchema } from "@app/contracts";
import { ApiError } from "@/services/api-error";
import { delay, throwIfScenario } from "@/mock-data/control";
import { db, newId, save, type MockReview } from "@/mock-data/db";
import { advance, valueView } from "@/mock-data/simulate";
import type { ValuesApi } from "@/services/values/types";

function fail(code: ErrorCode, detail: string): never {
    throw new ApiError(code, ERROR_STATUS[code], detail);
}

export const valuesMock: ValuesApi = {
    async review(valueId, body) {
        await delay();
        throwIfScenario("values.review");
        advance();
        const state = db();
        const value = state.values.find((v) => v.id === valueId);
        if (!value) fail("value_not_found", "No value with that id");

        // Only the current (latest extracted) version takes reviews; older ones are read-only.
        const version = state.versions.find((v) => v.id === value.versionId);
        const current = state.versions
            .filter((v) => v.documentId === version?.documentId && v.status === "extracted")
            .sort((a, b) => b.version - a.version)[0];
        if (!version || current?.id !== version.id) {
            fail("version_not_current", "A newer version finished extracting");
        }

        const review: MockReview = {
            id: newId(),
            valueId,
            action: body.action,
            correctedValue: null,
            note: null,
            carriedFromReviewId: null,
            createdAt: new Date().toISOString(),
        };
        if (body.action === "correct") {
            const defaultCurrency = value.value && typeof value.value === "object" ? value.value.currency : "USD";
            const normalised = normaliseValue(value.type, body.value, { defaultCurrency });
            if (!normalised.ok) fail("invalid_correction", `Not a valid ${value.type}: ${normalised.reason}`);
            review.correctedValue = normalised.value;
            review.note = body.note || null;
        }
        state.reviews.push(review);
        save();

        const view = valueView(state, value);
        if (!view.latestReview) throw new Error("review was not stored");
        return ReviewResponseSchema.parse({ review: view.latestReview, reviewState: view.reviewState });
    },
};
