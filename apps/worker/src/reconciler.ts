import type { ExtractionService, JobQueue, ReconcileResult } from "@app/core";
import type { Logger } from "pino";

/**
 * Postgres is the source of truth for job state, so this is the answer to restarts, crashes and FLUSHALL: expired
 * leases go back to queued (or failed after MAX_ATTEMPTS) and every queued version is re-added to the queue. Adding an
 * existing jobId is a no-op, so running it often is safe.
 */
export function createReconciler(extraction: ExtractionService, queue: JobQueue, logger: Logger) {
    let running = false;

    async function runOnce(): Promise<ReconcileResult | null> {
        if (running) return null; // a slow run must not overlap the next tick
        running = true;
        try {
            const result = await extraction.reconcile();
            for (const versionId of result.queued) {
                await queue.enqueueExtraction(versionId).catch((err: unknown) => {
                    logger.warn({ err, versionId }, "re-enqueue failed; next tick will try again");
                });
            }
            if (result.requeued || result.gaveUp) {
                logger.info({ requeued: result.requeued, gaveUp: result.gaveUp }, "expired leases reconciled");
            }
            return result;
        } catch (err) {
            logger.error({ err }, "reconcile failed; next tick will try again");
            return null;
        } finally {
            running = false;
        }
    }

    return {
        runOnce,
        /** Runs now, then every intervalMs. Returns a stop function. */
        start(intervalMs: number): () => void {
            void runOnce();
            const timer = setInterval(() => void runOnce(), intervalMs);
            return () => clearInterval(timer);
        },
    };
}
