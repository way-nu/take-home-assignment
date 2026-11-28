import { ReviewRequestSchema, ReviewResponseSchema, ValueParamsSchema } from "@app/contracts";
import type { ReviewsService } from "@app/core";
import { Router } from "express";
import { validated } from "@/middleware/validate";

export function valuesRouter(reviews: ReviewsService): Router {
    const router = Router();

    /** Approve or correct one value. Reviews are append-only; the latest one wins. */
    router.post("/values/:id/review", async (req, res) => {
        const { params, body } = validated(req, {
            params: ValueParamsSchema,
            body: ReviewRequestSchema,
            notFound: "value_not_found",
        });
        res.status(201).json(ReviewResponseSchema.parse(await reviews.review(params.id, body)));
    });

    return router;
}
