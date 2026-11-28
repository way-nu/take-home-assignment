import { createBullmqJobQueue } from "@app/adapters/bullmq";
import {
    createDocumentsService,
    createHealthService,
    createReviewsService,
    type DocumentsService,
    type HealthService,
    type JobQueue,
    type ReviewsService,
} from "@app/core";
import { createDb, type Db } from "@app/db";
import type { Logger } from "pino";
import type { Config } from "@/config";
import { createLogger } from "@/logger";

/** Composition root: db client + adapters -> core services, built once. */
export interface Container {
    config: Config;
    logger: Logger;
    db: Db;
    documents: DocumentsService;
    reviews: ReviewsService;
    health: HealthService;
    /** Releases connections on shutdown. */
    close(): Promise<void>;
}

/** Tests swap adapters (an in-memory queue) without touching the rest of the wiring. */
export interface ContainerOverrides {
    queue?: JobQueue;
}

export function createContainer(config: Config, overrides: ContainerOverrides = {}): Container {
    const logger = createLogger(config);
    // The pg pool and the Redis client connect lazily, so building the container never blocks.
    const db = createDb(config.DATABASE_URL);
    const queue = overrides.queue ?? createBullmqJobQueue(config.REDIS_URL);
    return {
        config,
        logger,
        db,
        documents: createDocumentsService({ db, queue, logger }),
        reviews: createReviewsService({ db }),
        health: createHealthService({ db, queue }),
        close: async () => {
            await queue.close();
            await db.$disconnect();
        },
    };
}
