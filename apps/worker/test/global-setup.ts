import { prepareTestDatabase, testDatabaseUrl } from "@app/db/testing";

export async function setup(): Promise<void> {
    await prepareTestDatabase(testDatabaseUrl("worker"));
}
