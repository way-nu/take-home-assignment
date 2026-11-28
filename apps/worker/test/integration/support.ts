import { readFileSync } from "node:fs";
import path from "node:path";
import { FakeLlmClient, InMemoryJobQueue } from "@app/adapters/fakes";
import { createDocumentsService, type PdfParser } from "@app/core";
import { correctAnswerFor } from "@app/core/testing";
import { testDatabaseUrl } from "@app/db/testing";
import { parseConfig } from "@/config";
import { createContainer } from "@/container";

const FIXTURES = path.resolve(import.meta.dirname, "../../../../fixtures/documents");

export function fixture(name: string): { fileName: string; bytes: Buffer } {
    return { fileName: name, bytes: readFileSync(path.join(FIXTURES, name)) };
}

/**
 * The worker's real wiring on its test database: real unpdf on the fixture PDFs, a scripted model that answers each
 * fixture correctly (override per test), an in-memory queue. Uploads go through the real documents service.
 */
export function createTestWorker(options: { pdf?: PdfParser; leaseSeconds?: number } = {}) {
    const llm = new FakeLlmClient(correctAnswerFor);
    const queue = new InMemoryJobQueue();
    const config = parseConfig({
        NODE_ENV: "test",
        LOG_LEVEL: "silent",
        DATABASE_URL: testDatabaseUrl("worker"),
        GEMINI_API_KEY: "test-key-never-used",
        LEASE_SECONDS: String(options.leaseSeconds ?? 120),
        MAX_ATTEMPTS: "3",
    });
    const container = createContainer(config, { llm, queue, ...(options.pdf ? { pdf: options.pdf } : {}) });
    const documents = createDocumentsService({ db: container.db, queue, logger: container.logger });
    return { ...container, llm, queue, documents };
}

/** A promise you resolve from outside, to hold the fake model mid-call. */
export function gate(): { wait: Promise<void>; open: () => void } {
    let open = () => {};
    const wait = new Promise<void>((resolve) => {
        open = resolve;
    });
    return { wait, open };
}
