export type { Db, DbClient, DbTx } from "@app/db";

/**
 * Prisma codes for "the database isn't there right now": can't reach it, connect timeout, connection closed, pool
 * timeout. Checked by code (not by class) so callers don't need Prisma's runtime.
 */
const UNAVAILABLE_CODES = new Set(["P1001", "P1002", "P1017", "P2024"]);

export function isDatabaseUnavailable(err: unknown): boolean {
    return (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        typeof err.code === "string" &&
        UNAVAILABLE_CODES.has(err.code)
    );
}
