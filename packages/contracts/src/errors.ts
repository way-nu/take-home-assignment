import { z } from "zod";

/** Every error code the API can return. Part of the API contract: the UI maps each one to friendly text. */
export const ERROR_CODES = [
    "validation_failed",
    "invalid_correction",
    "file_too_large",
    "not_a_pdf",
    "document_not_found",
    "value_not_found",
    "route_not_found",
    "version_not_current",
    "not_retryable",
    "service_unavailable",
    "internal_error",
] as const;

export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorBodySchema = z.object({
    error: ErrorCodeSchema,
    detail: z.string(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

/** The HTTP status each code is sent with. Used by the API's AppError and by the UI's mock. */
export const ERROR_STATUS: Record<ErrorCode, number> = {
    validation_failed: 422,
    invalid_correction: 422,
    file_too_large: 413,
    not_a_pdf: 415,
    document_not_found: 404,
    value_not_found: 404,
    route_not_found: 404,
    version_not_current: 409,
    not_retryable: 409,
    service_unavailable: 503,
    internal_error: 500,
};
