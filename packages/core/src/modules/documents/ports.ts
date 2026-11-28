/** Delivers "extract version X" to the worker. Postgres owns the job state; the queue only carries the id. */
export interface JobQueue {
    /** Idempotent: adding an id that's already waiting does nothing. */
    enqueueExtraction(versionId: string): Promise<void>;
    /** Resolves when the broker answers; for the readiness probe. */
    ping(): Promise<void>;
    close(): Promise<void>;
}
