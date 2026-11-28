import { EXTRACTION_QUEUE, type ExtractJobData } from "@app/adapters/bullmq";
import { RECONCILE_INTERVAL_MS } from "@app/core";
import { Worker } from "bullmq";
import { getConfig } from "@/config";
import { createContainer } from "@/container";
import { createExtractProcessor } from "@/extract.job";
import { createReconciler } from "@/reconciler";

const SHUTDOWN_TIMEOUT_MS = 30_000;

const config = getConfig();
const container = createContainer(config);
const { logger } = container;

const worker = new Worker<ExtractJobData>(EXTRACTION_QUEUE, createExtractProcessor(container.extraction, logger), {
    // BullMQ's blocking connection needs maxRetriesPerRequest: null.
    connection: { url: config.REDIS_URL, maxRetriesPerRequest: null },
    concurrency: config.WORKER_CONCURRENCY,
});
worker.on("error", (err) => logger.error({ err }, "worker connection error"));
worker.on("failed", (job, err) => logger.error({ err, jobId: job?.id }, "job failed unexpectedly"));

const stopReconciler = createReconciler(container.extraction, container.queue, logger).start(RECONCILE_INTERVAL_MS);
logger.info({ concurrency: config.WORKER_CONCURRENCY, model: config.GEMINI_MODEL }, "worker started");

async function shutdown(signal: NodeJS.Signals): Promise<void> {
    logger.info({ signal }, "shutting down");
    setTimeout(() => {
        logger.error("shutdown timed out, forcing exit");
        process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
    stopReconciler();
    // Waits for running jobs; anything cut off keeps its lease and the reconciler requeues it after expiry.
    await worker.close();
    await container.close();
    process.exit(0);
}

process.on("SIGTERM", (signal) => void shutdown(signal));
process.on("SIGINT", (signal) => void shutdown(signal));
