import { z } from "zod";
import { DOCUMENT_ID_PATTERN } from "./constants";
import { DocTypeSchema, VersionStatusSchema } from "./enums";
import { ValueViewSchema } from "./values";

/** Review buckets for one version. They don't overlap: `gaps` counts unreviewed gaps, `pending` unreviewed values. */
export const ProgressSchema = z.object({
    version: z.number().int(),
    pending: z.number().int(),
    approved: z.number().int(),
    corrected: z.number().int(),
    carriedOver: z.number().int(),
    gaps: z.number().int(),
    total: z.number().int(),
});
export type Progress = z.infer<typeof ProgressSchema>;

export const VersionSummarySchema = z.object({
    version: z.number().int(),
    status: VersionStatusSchema,
    fileName: z.string(),
    attempts: z.number().int(),
    error: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    extractedAt: z.iso.datetime().nullable(),
    /** Review progress, for extracted versions only. */
    progress: ProgressSchema.nullable(),
});
export type VersionSummary = z.infer<typeof VersionSummarySchema>;

export const DocumentListItemSchema = z.object({
    id: z.string(),
    type: DocTypeSchema,
    title: z.string(),
    /** Last version that finished extracting; null until the first one does. */
    currentVersion: z.number().int().nullable(),
    /** Newest version that wasn't superseded: what's happening right now. */
    latest: VersionSummarySchema,
    /** Progress of the current version. */
    progress: ProgressSchema.nullable(),
});
export type DocumentListItem = z.infer<typeof DocumentListItemSchema>;
export const DocumentListSchema = z.array(DocumentListItemSchema);

export const DocumentViewSchema = z.object({
    id: z.string(),
    type: DocTypeSchema,
    title: z.string(),
    /** The version shown: ?version=N, else the current version, else the latest. */
    version: z.number().int(),
    status: VersionStatusSchema,
    error: z.string().nullable(),
    attempts: z.number().int(),
    updatedAt: z.iso.datetime(),
    currentVersion: z.number().int().nullable(),
    latest: VersionSummarySchema,
    parsedText: z.string().nullable(),
    values: z.array(ValueViewSchema),
    progress: ProgressSchema.nullable(),
});
export type DocumentView = z.infer<typeof DocumentViewSchema>;

/** Seeded ids (`doc-invoice-001`) and uploaded uuids. Anything else can't name a document (and never reaches SQL). */
export const DocumentParamsSchema = z.object({ id: z.string().regex(DOCUMENT_ID_PATTERN) });
export const DocumentQuerySchema = z.object({ version: z.coerce.number().int().positive().optional() });

export const UploadRequestSchema = z.object({
    type: DocTypeSchema,
    title: z.string().trim().min(1).max(200).optional(),
});
export type UploadRequest = z.infer<typeof UploadRequestSchema>;

export const UploadResponseSchema = z.object({
    id: z.string(),
    version: z.number().int(),
    status: z.literal("queued"),
});
export type UploadResponse = z.infer<typeof UploadResponseSchema>;

export const NewVersionResponseSchema = UploadResponseSchema.extend({
    supersededVersions: z.array(z.number().int()),
});
export type NewVersionResponse = z.infer<typeof NewVersionResponseSchema>;

export const RetryResponseSchema = z.object({ status: z.literal("queued") });
export type RetryResponse = z.infer<typeof RetryResponseSchema>;

export const VersionListSchema = z.array(VersionSummarySchema);
