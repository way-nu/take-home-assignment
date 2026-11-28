import { readFileSync } from "node:fs";
import path from "node:path";
import { InMemoryJobQueue } from "@app/adapters/fakes";
import { testDatabaseUrl } from "@app/db/testing";
import { createApp } from "@/app";
import { parseConfig } from "@/config";
import { createContainer } from "@/container";

const FIXTURES = path.resolve(import.meta.dirname, "../../../../fixtures/documents");

export function fixturePdf(name: string): Buffer {
    return readFileSync(path.join(FIXTURES, name));
}

/** The real app on the api test database, with an in-memory queue so tests can see what was enqueued. */
export function createTestApp() {
    const queue = new InMemoryJobQueue();
    const config = parseConfig({ NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL: testDatabaseUrl("api") });
    const container = createContainer(config, { queue });
    return { app: createApp(container), container, queue, db: container.db };
}
