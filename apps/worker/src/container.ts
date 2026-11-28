import { createBullmqJobQueue } from "@app/adapters/bullmq";
import { createGeminiLlmClient } from "@app/adapters/gemini";
import { createUnpdfParser } from "@app/adapters/unpdf";
import {
    createExtractionService,
    type ExtractionService,
    type JobQueue,
    type LlmClient,
    type PdfParser,
} from "@app/core";
import { createDb, type Db } from "@app/db";
import type { Logger } from "pino";
import type { Config } from "@/config";
import { createLogger } from "@/logger";

/** Composition root: db client + adapters -> the extraction service. */
export interface Container {
    config: Config;
    logger: Logger;
    db: Db;
    /** Producer side, used by the reconciler to re-add queued versions. */
    queue: JobQueue;
    extraction: ExtractionService;
    close(): Promise<void>;
}

/** Tests swap the LLM (scripted), the queue (in memory) or the parser. */
export interface ContainerOverrides {
    llm?: LlmClient;
    queue?: JobQueue;
    pdf?: PdfParser;
}

export function createContainer(config: Config, overrides: ContainerOverrides = {}): Container {
    const logger = createLogger(config);
    const db = createDb(config.DATABASE_URL);
    const queue = overrides.queue ?? createBullmqJobQueue(config.REDIS_URL);
    const llm = overrides.llm ?? createGeminiLlmClient({ apiKey: config.GEMINI_API_KEY, model: config.GEMINI_MODEL });
    const extraction = createExtractionService({
        db,
        llm,
        pdf: overrides.pdf ?? createUnpdfParser(),
        logger,
        leaseSeconds: config.LEASE_SECONDS,
        maxAttempts: config.MAX_ATTEMPTS,
    });
    return {
        config,
        logger,
        db,
        queue,
        extraction,
        close: async () => {
            await queue.close();
            await db.$disconnect();
        },
    };
}
