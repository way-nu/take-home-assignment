/** Every `*_by` column until auth exists. */
export const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000000";

export const DOC_TYPES = ["invoice", "lease", "market_report"] as const;
export const VERSION_STATUSES = ["queued", "extracting", "extracted", "failed", "superseded"] as const;
export const FIELD_TYPES = ["string", "date", "money", "number", "percent"] as const;
export const CHANGE_STATUSES = ["new", "unchanged", "changed"] as const;
export const REVIEW_ACTIONS = ["approve", "correct"] as const;
/** Derived from a value's latest review: none -> pending, carried -> carried_over, else the action. */
export const REVIEW_STATES = ["pending", "approved", "corrected", "carried_over"] as const;
export const GAP_CODES = [
    "NOT_IN_DOCUMENT",
    "EVIDENCE_NOT_FOUND",
    "VALUE_NOT_IN_EVIDENCE",
    "NO_EVIDENCE",
    "UNPARSEABLE_VALUE",
    "MISSING_FROM_RESPONSE",
] as const;

/** Upload limit, checked by the API (413) and shown in the UI. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** Longest correction note a reviewer can save. */
export const MAX_NOTE_LENGTH = 500;
/** Longest corrected value a reviewer can save (every expected field is far shorter). */
export const MAX_CORRECTION_LENGTH = 500;
/** What a document id may look like: letters, digits, `-` and `_`, up to 100 characters. */
export const DOCUMENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

/** Why a whole extraction run failed; the version's `error` is `<code>: <detail>`. */
export const EXTRACTION_FAILURE_CODES = [
    "no_text",
    "unreadable_pdf",
    "encrypted_pdf",
    "llm_error",
    "llm_timeout",
    "llm_bad_output",
    "internal_error",
] as const;
/** Failures that come from the file itself: retrying gives the same result, a new version is the fix. */
export const FILE_FAILURE_CODES = ["no_text", "unreadable_pdf", "encrypted_pdf"] as const;
