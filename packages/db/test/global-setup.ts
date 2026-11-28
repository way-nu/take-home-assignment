import { prepareTestDatabase } from "../src/testing";

export async function setup(): Promise<void> {
    await prepareTestDatabase();
}
