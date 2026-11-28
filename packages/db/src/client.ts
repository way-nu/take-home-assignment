import { PrismaPg } from "@prisma/adapter-pg";
import type { ITXClientDenyList } from "@prisma/client/runtime/client";
import { Prisma, PrismaClient } from "./generated/client";

/** Reads that get `deleted_at IS NULL` added unless the caller filters on deletedAt itself. */
const READ_OPERATIONS = new Set([
    "findMany",
    "findFirst",
    "findFirstOrThrow",
    "findUnique",
    "findUniqueOrThrow",
    "count",
    "aggregate",
    "groupBy",
]);

interface WhereArgs {
    where?: Record<string, unknown>;
}

/**
 * Soft delete: every read skips rows with deleted_at set. A caller that passes its own `deletedAt` condition (for
 * example `deletedAt: { not: null }`) keeps it, which is the explicit opt-out.
 */
const softDelete = Prisma.defineExtension({
    name: "soft-delete",
    query: {
        $allModels: {
            async $allOperations({ operation, args, query }) {
                if (READ_OPERATIONS.has(operation)) {
                    const withWhere = args as WhereArgs;
                    if (!withWhere.where || !("deletedAt" in withWhere.where)) {
                        withWhere.where = { ...withWhere.where, deletedAt: null };
                    }
                }
                return query(args);
            },
        },
    },
});

export function createDb(databaseUrl: string) {
    const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
    return client.$extends(softDelete);
}

/** The app's client: soft-delete filtered reads. */
export type Db = ReturnType<typeof createDb>;

/** What `db.$transaction(async (tx) => …)` hands the callback: the client minus connection/transaction methods. */
export type DbTx = Omit<Db, ITXClientDenyList>;

/** Repositories accept either, so the service decides whether a call runs inside a transaction. */
export type DbClient = Db | DbTx;
