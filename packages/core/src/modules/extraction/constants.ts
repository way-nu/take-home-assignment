/** One Gemini call per version; no retries inside the client. */
export const LLM_TIMEOUT_MS = 60_000;

/** Less parsed text than this means a scanned or empty PDF: the run fails instead of asking the model to guess. */
export const MIN_TEXT_LENGTH = 20;

/** The reconciler runs on worker boot and then on this interval. */
export const RECONCILE_INTERVAL_MS = 30_000;

/** Longest error text kept on a failed version (the full error is in the attempt row and the logs). */
export const MAX_ERROR_LENGTH = 500;
