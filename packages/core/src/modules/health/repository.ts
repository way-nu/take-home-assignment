import type { DbClient } from "../../shared/db";

export const healthRepository = {
    async ping(db: DbClient): Promise<void> {
        await db.$queryRaw`SELECT 1`;
    },
};
