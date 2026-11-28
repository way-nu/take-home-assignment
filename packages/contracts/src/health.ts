import { z } from "zod";

/** Liveness: the process is up. */
export const HealthResponseSchema = z.object({
    status: z.literal("ok"),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const DependencyStatusSchema = z.enum(["ok", "down"]);
export type DependencyStatus = z.infer<typeof DependencyStatusSchema>;

/** Readiness: Postgres and Redis both answer. Sent with 200 when ready, 503 when not. */
export const ReadinessResponseSchema = z.object({
    status: z.enum(["ok", "unavailable"]),
    checks: z.object({ postgres: DependencyStatusSchema, redis: DependencyStatusSchema }),
});
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
