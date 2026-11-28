import { z } from "zod";
import { MAX_CORRECTION_LENGTH, MAX_NOTE_LENGTH } from "./constants";
import { ChangeStatusSchema, FieldTypeSchema, GapCodeSchema, ReviewActionSchema, ReviewStateSchema } from "./enums";

/** Money is a decimal string, never a float. */
export const MoneyValueSchema = z.object({
    amount: z.string().regex(/^-?\d+\.\d{2}$/),
    currency: z.string().regex(/^[A-Z]{3}$/),
});
export type MoneyValue = z.infer<typeof MoneyValueSchema>;

/** string and date and percent are strings ("2025-09-14", "4.2"), number is a number, money an object. */
export const FieldValueSchema = z.union([z.string(), z.number(), MoneyValueSchema]);
export type FieldValue = z.infer<typeof FieldValueSchema>;

export const GapSchema = z.object({
    code: GapCodeSchema,
    reason: z.string(),
});
export type Gap = z.infer<typeof GapSchema>;

export const ReviewSchema = z.object({
    id: z.string(),
    action: ReviewActionSchema,
    correctedValue: FieldValueSchema.nullable(),
    note: z.string().nullable(),
    /** Set when this review was copied forward from an earlier version's review. */
    carriedFromVersion: z.number().int().nullable(),
    createdAt: z.iso.datetime(),
});
export type Review = z.infer<typeof ReviewSchema>;

export const PreviousValueSchema = z.object({
    version: z.number().int(),
    value: FieldValueSchema.nullable(),
    evidence: z.string().nullable(),
    gap: GapSchema.nullable(),
    review: ReviewSchema.nullable(),
});
export type PreviousValue = z.infer<typeof PreviousValueSchema>;

export const ValueViewSchema = z.object({
    id: z.string(),
    field: z.string(),
    type: FieldTypeSchema,
    /** What the model extracted. null = gap. */
    value: FieldValueSchema.nullable(),
    /** Latest correction, else the extracted value. */
    effectiveValue: FieldValueSchema.nullable(),
    evidence: z.string().nullable(),
    /** [start, end) offsets into the version's raw parsedText. */
    evidenceSpan: z.tuple([z.number().int(), z.number().int()]).nullable(),
    gap: GapSchema.nullable(),
    changeStatus: ChangeStatusSchema,
    reviewState: ReviewStateSchema,
    latestReview: ReviewSchema.nullable(),
    /** The baseline version's value, set when changeStatus is "changed". */
    previous: PreviousValueSchema.nullable(),
});
export type ValueView = z.infer<typeof ValueViewSchema>;

export const ValueParamsSchema = z.object({ id: z.uuid() });

export const ReviewRequestSchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("approve") }),
    z.object({
        action: z.literal("correct"),
        /** Raw reviewer input; the server normalises it by the field's type. */
        value: z.string().trim().min(1).max(MAX_CORRECTION_LENGTH),
        note: z.string().trim().max(MAX_NOTE_LENGTH).optional(),
    }),
]);
export type ReviewRequest = z.infer<typeof ReviewRequestSchema>;

export const ReviewResponseSchema = z.object({
    review: ReviewSchema,
    reviewState: ReviewStateSchema,
});
export type ReviewResponse = z.infer<typeof ReviewResponseSchema>;
