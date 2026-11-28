import type { ErrorCode, FieldType, GapCode } from "@app/contracts";

export const COPY = {
    back: "Documents",
    uploadVersion: "Upload new version",
    current: "current",
    loading: "Loading document…",
    notFoundTitle: "Document not found",
    notFoundMessage: "It may have been removed, or the link is wrong.",
    loadErrorTitle: "Couldn't load this document",
    loadErrorMessage: "Check your connection and try again.",
    sections: {
        changed: "Needs review",
        gaps: "Gaps",
        pending: "Pending",
        carried: "Carried over from",
        reviewed: "Reviewed",
    },
    approve: "Approve",
    correct: "Correct",
    addValue: "Add value",
    confirmGap: "Confirm not in document",
    saving: "Saving…",
    noValue: "No value",
    history: "Versions",
};

export const GAP_TITLES: Record<GapCode, string> = {
    NOT_IN_DOCUMENT: "Not in document.",
    EVIDENCE_NOT_FOUND: "Quote not found in the text.",
    VALUE_NOT_IN_EVIDENCE: "Value doesn't match its quote.",
    NO_EVIDENCE: "No quote given.",
    UNPARSEABLE_VALUE: "Couldn't read the value.",
    MISSING_FROM_RESPONSE: "Not returned by the model.",
};

/** invalid_correction, worded for the field's type. */
export const INVALID_CORRECTION_TEXT: Record<FieldType, { title: string; body: string }> = {
    date: { title: "That doesn't look like a date.", body: "Use a format like 2025-11-13." },
    money: { title: "That doesn't look like an amount.", body: "Use a format like $1,985.00." },
    percent: { title: "That doesn't look like a percentage.", body: "Use a format like 4.2%." },
    number: { title: "That doesn't look like a number.", body: "Use a format like 24." },
    string: { title: "The value can't be empty.", body: "Type the correct value and save again." },
};

export const REVIEW_ERROR_TEXT: Partial<Record<ErrorCode, { title: string; body: string }>> = {
    version_not_current: { title: "A newer version finished extracting.", body: "This review wasn't saved." },
    value_not_found: { title: "This value no longer exists.", body: "Reload the page to see the latest values." },
    validation_failed: { title: "That review couldn't be saved.", body: "Check the value and try again." },
};

export const REVIEW_ERROR_FALLBACK = { title: "Couldn't save the review.", body: "Try again in a moment." };

export const RETRY_ERROR_TEXT: Partial<Record<ErrorCode, string>> = {
    not_retryable: "This version is already being extracted.",
};
export const RETRY_ERROR_FALLBACK = "Couldn't start the retry. Try again in a moment.";
