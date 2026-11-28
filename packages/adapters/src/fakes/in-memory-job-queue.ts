import type { JobQueue } from "@app/core";

/**
 * Records enqueued version ids. `failNext()` makes the next enqueue throw, like Redis being down; `down` makes ping
 * fail, for readiness.
 */
export class InMemoryJobQueue implements JobQueue {
    readonly enqueued: string[] = [];
    private failing = false;
    down = false;

    failNext(): void {
        this.failing = true;
    }

    async enqueueExtraction(versionId: string): Promise<void> {
        if (this.failing) {
            this.failing = false;
            throw new Error("redis unavailable");
        }
        if (!this.enqueued.includes(versionId)) this.enqueued.push(versionId);
    }

    async ping(): Promise<void> {
        if (this.down) throw new Error("redis unavailable");
    }

    async close(): Promise<void> {}
}
