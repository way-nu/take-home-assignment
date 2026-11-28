import type { ErrorCode } from "@app/contracts";

/**
 * Named failure scenarios per endpoint, switched on from the console or Playwright:
 * window.__mock.setScenario("documents.upload", "file_too_large"). One per error code the API can return.
 */

export interface ScenarioError {
    code: ErrorCode;
    detail: string;
}

export const DOCUMENT_SCENARIOS = {
    "documents.list": {
        service_unavailable: { code: "service_unavailable", detail: "The database is unreachable" },
        internal_error: { code: "internal_error", detail: "Something went wrong" },
        empty: null,
    },
    "documents.get": {
        service_unavailable: { code: "service_unavailable", detail: "The database is unreachable" },
        document_not_found: { code: "document_not_found", detail: "No document with that id" },
        internal_error: { code: "internal_error", detail: "Something went wrong" },
    },
    "documents.upload": {
        service_unavailable: { code: "service_unavailable", detail: "The database is unreachable" },
        validation_failed: { code: "validation_failed", detail: "type: Invalid option" },
        file_too_large: { code: "file_too_large", detail: "File is larger than 10 MB" },
        not_a_pdf: { code: "not_a_pdf", detail: "File does not start with %PDF-" },
        internal_error: { code: "internal_error", detail: "Something went wrong" },
    },
    "documents.uploadVersion": {
        service_unavailable: { code: "service_unavailable", detail: "The database is unreachable" },
        document_not_found: { code: "document_not_found", detail: "No document with that id" },
        file_too_large: { code: "file_too_large", detail: "File is larger than 10 MB" },
        not_a_pdf: { code: "not_a_pdf", detail: "File does not start with %PDF-" },
    },
    "documents.retry": {
        service_unavailable: { code: "service_unavailable", detail: "The database is unreachable" },
        not_retryable: { code: "not_retryable", detail: "Only failed versions can be retried" },
    },
} satisfies Record<string, Record<string, ScenarioError | null>>;

export const VALUE_SCENARIOS = {
    "values.review": {
        service_unavailable: { code: "service_unavailable", detail: "The database is unreachable" },
        invalid_correction: { code: "invalid_correction", detail: "Value does not parse as the field's type" },
        version_not_current: { code: "version_not_current", detail: "A newer version finished extracting" },
        value_not_found: { code: "value_not_found", detail: "No value with that id" },
        internal_error: { code: "internal_error", detail: "Something went wrong" },
    },
} satisfies Record<string, Record<string, ScenarioError>>;

/** Not an endpoint: how the simulated worker ends an extraction. */
export const EXTRACTION_SCENARIOS = { failed: null, unreadable_pdf: null, encrypted_pdf: null, stuck: null } as const;

/** The version's `error` each failing extraction scenario ends with, worded like the worker's. */
export const EXTRACTION_FAILURE_ERRORS = {
    failed: "llm_timeout: Gemini didn't respond within 60 s",
    unreadable_pdf: "unreadable_pdf: Invalid PDF structure.",
    encrypted_pdf: "encrypted_pdf: The PDF is password-protected",
} as const;
