import type { ExtractionFailureCode } from "@app/contracts";

/**
 * A run that broke as a whole (unreadable PDF, LLM down, unusable output). The version goes to `failed` with
 * `code: message` as its error, and the UI offers Retry. A gap is not one of these: it's one field in a run that
 * worked.
 */
export class ExtractionFailure extends Error {
    constructor(
        readonly code: Exclude<ExtractionFailureCode, "internal_error">,
        message: string,
        options?: { cause?: unknown },
    ) {
        super(message, options);
        this.name = "ExtractionFailure";
    }
}
