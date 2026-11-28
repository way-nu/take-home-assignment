import type { JobQueue } from "@app/core";
import { Queue } from "bullmq";
import { EXTRACT_JOB, EXTRACTION_QUEUE, type ExtractJobData } from "./constants";

/** How long an HTTP caller waits on Redis before giving up (the reconciler re-adds anything left queued). */
const ENQUEUE_TIMEOUT_MS = 2000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`enqueue timed out after ${ms} ms`)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Producer side of the extraction queue. jobId = versionId, so re-adding a waiting job is a no-op (a bonus: the
 * real guarantees are the conditional claim and the fenced commit). BullMQ keeps no history: postgres owns job state.
 *
 * Bounded for HTTP callers: while Redis is unreachable, ioredis holds the command and the caller gets an error after
 * ENQUEUE_TIMEOUT_MS. (Disabling the offline queue instead fails every add made before the first connect.)
 */
export function createBullmqJobQueue(redisUrl: string): JobQueue {
    const queue = new Queue<ExtractJobData>(EXTRACTION_QUEUE, { connection: { url: redisUrl } });
    // Without a listener an unreachable Redis becomes an unhandled 'error' event; the failed add() is what matters.
    queue.on("error", () => undefined);

    return {
        async enqueueExtraction(versionId) {
            await withTimeout(
                queue.add(
                    EXTRACT_JOB,
                    { versionId },
                    { jobId: versionId, removeOnComplete: true, removeOnFail: true, attempts: 1 },
                ),
                ENQUEUE_TIMEOUT_MS,
            );
        },
        /** A round trip to Redis (BullMQ 6's client type has no PING; `getVersion` runs INFO). */
        async ping() {
            await queue.getVersion();
        },
        close: () => queue.close(),
    };
}
