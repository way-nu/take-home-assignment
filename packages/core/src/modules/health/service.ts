import type { DependencyStatus, ReadinessResponse } from "@app/contracts";
import type { Db } from "../../shared/db";
import type { JobQueue } from "../documents";
import { READINESS_TIMEOUT_MS } from "./constants";
import { healthRepository as repo } from "./repository";

export interface HealthService {
    /** Postgres (`SELECT 1`) and Redis (`PING`), each bounded by READINESS_TIMEOUT_MS. Never throws. */
    readiness(): Promise<ReadinessResponse>;
}

export interface HealthServiceDeps {
    db: Db;
    queue: JobQueue;
}

async function check(probe: () => Promise<void>): Promise<DependencyStatus> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), READINESS_TIMEOUT_MS);
    });
    try {
        await Promise.race([probe(), timeout]);
        return "ok";
    } catch {
        return "down";
    } finally {
        clearTimeout(timer);
    }
}

export function createHealthService({ db, queue }: HealthServiceDeps): HealthService {
    return {
        async readiness() {
            const [postgres, redis] = await Promise.all([check(() => repo.ping(db)), check(() => queue.ping())]);
            return { status: postgres === "ok" && redis === "ok" ? "ok" : "unavailable", checks: { postgres, redis } };
        },
    };
}
