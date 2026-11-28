import { z } from "zod";
import {
    CHANGE_STATUSES,
    DOC_TYPES,
    EXTRACTION_FAILURE_CODES,
    FIELD_TYPES,
    GAP_CODES,
    REVIEW_ACTIONS,
    REVIEW_STATES,
    VERSION_STATUSES,
} from "./constants";

export const DocTypeSchema = z.enum(DOC_TYPES);
export type DocType = z.infer<typeof DocTypeSchema>;

export const VersionStatusSchema = z.enum(VERSION_STATUSES);
export type VersionStatus = z.infer<typeof VersionStatusSchema>;

export const FieldTypeSchema = z.enum(FIELD_TYPES);
export type FieldType = z.infer<typeof FieldTypeSchema>;

export const ChangeStatusSchema = z.enum(CHANGE_STATUSES);
export type ChangeStatus = z.infer<typeof ChangeStatusSchema>;

export const ReviewActionSchema = z.enum(REVIEW_ACTIONS);
export type ReviewAction = z.infer<typeof ReviewActionSchema>;

export const ReviewStateSchema = z.enum(REVIEW_STATES);
export type ReviewState = z.infer<typeof ReviewStateSchema>;

export const GapCodeSchema = z.enum(GAP_CODES);
export type GapCode = z.infer<typeof GapCodeSchema>;

export const ExtractionFailureCodeSchema = z.enum(EXTRACTION_FAILURE_CODES);
export type ExtractionFailureCode = z.infer<typeof ExtractionFailureCodeSchema>;
