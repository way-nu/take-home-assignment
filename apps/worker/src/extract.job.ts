import type { ExtractJobData } from "@app/adapters/bullmq";
import type { ExtractionService } from "@app/core";
import type { Job } from "bullmq";
import type { Logger } from "pino";

/**
 * The BullMQ processor: one call to the extraction service. It never throws back to BullMQ: failure is a state on the
 * version (failed + error + attempt row), and retries come from the Retry button or the reconciler's lease path.
 */
export function createExtractProcessor(extraction: ExtractionService, logger: Logger) {
    return async (job: Job<ExtractJobData>): Promise<string> => {
        const { versionId } = job.data;
        const outcome = await extraction.process(versionId);
        logger.info({ versionId, outcome }, "extract job done");
        return outcome;
    };
}
