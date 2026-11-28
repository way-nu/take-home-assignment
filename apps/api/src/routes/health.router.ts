import { HealthResponseSchema, ReadinessResponseSchema } from "@app/contracts";
import type { HealthService } from "@app/core";
import { Router } from "express";

export function healthRouter(health: HealthService): Router {
    const router = Router();

    /** Liveness: the process answers. Doesn't touch Postgres or Redis. */
    router.get("/health", (_req, res) => {
        res.json(HealthResponseSchema.parse({ status: "ok" }));
    });

    /** Readiness: 200 when Postgres and Redis both answer, else 503 with which one is down. */
    router.get("/health/ready", async (_req, res) => {
        const result = await health.readiness();
        res.status(result.status === "ok" ? 200 : 503).json(ReadinessResponseSchema.parse(result));
    });

    return router;
}
