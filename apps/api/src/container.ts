import { createDb, type Db } from "@app/db";
import type { Logger } from "pino";
import type { Config } from "@/config";
import { createLogger } from "@/logger";

/** Composition root: everything the routes need, built once. Core services get wired in here as they land. */
export interface Container {
    config: Config;
    logger: Logger;
    db: Db;
    /** Releases connections on shutdown. */
    close(): Promise<void>;
}

export function createContainer(config: Config): Container {
    // The pg pool connects lazily, so building the container never blocks on the database.
    const db = createDb(config.DATABASE_URL);
    return {
        config,
        logger: createLogger(config),
        db,
        close: () => db.$disconnect(),
    };
}
