import { Queue } from "bullmq";
import { afterAll, describe, expect, it } from "vitest";
import { EXTRACTION_QUEUE } from "../src/bullmq/constants";
import { createBullmqJobQueue } from "../src/bullmq/job-queue";

// Redis db 15 keeps test jobs away from the dev queue (db 0).
const REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://localhost:6379/15";

const inspector = new Queue(EXTRACTION_QUEUE, { connection: { url: REDIS_URL } });

afterAll(async () => {
    await inspector.obliterate({ force: true });
    await inspector.close();
});

describe("BullMQ job queue", () => {
    it("adds one job per version, keyed by the version id", async () => {
        const queue = createBullmqJobQueue(REDIS_URL);
        await queue.enqueueExtraction("version-1");
        await queue.enqueueExtraction("version-1");
        await queue.close();

        expect(await inspector.getJobCounts("waiting")).toEqual({ waiting: 1 });
        expect((await inspector.getJob("version-1"))?.data).toEqual({ versionId: "version-1" });
    });

    it("fails fast when Redis is unreachable instead of hanging the caller", async () => {
        const queue = createBullmqJobQueue("redis://localhost:6390");
        const started = Date.now();
        await expect(queue.enqueueExtraction("version-2")).rejects.toThrow();
        expect(Date.now() - started).toBeLessThan(3000);
        await queue.close();
    });

    it("answers ping when Redis is up (the readiness probe)", async () => {
        const queue = createBullmqJobQueue(REDIS_URL);
        await expect(queue.ping()).resolves.toBeUndefined();
        await queue.close();
    });
});
