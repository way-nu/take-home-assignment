import { execFileSync } from "node:child_process";
import path from "node:path";
import pg from "pg";
import type { Db } from "./client";

const TEST_SERVER = process.env.TEST_DATABASE_SERVER ?? "postgresql://postgres:postgres@localhost:5433";

/**
 * Integration tests use their own databases on the compose postgres, never the dev one, and one per package so
 * packages tested in parallel by turbo don't truncate each other's rows.
 */
export function testDatabaseUrl(suffix: string): string {
    return `${TEST_SERVER}/lomi-pdf-extractor-test-${suffix}`;
}

export const TEST_DATABASE_URL = testDatabaseUrl("db");

const PACKAGE_DIR = path.resolve(import.meta.dirname, "..");

/**
 * Creates the test database if it's missing and applies every migration. Call once from a Vitest globalSetup.
 * Needs the compose postgres: `docker compose up -d postgres`.
 */
export async function prepareTestDatabase(url: string = TEST_DATABASE_URL): Promise<void> {
    const target = new URL(url);
    const name = decodeURIComponent(target.pathname.slice(1));
    const admin = new URL(url);
    admin.pathname = "/postgres";

    const client = new pg.Client({ connectionString: admin.toString() });
    try {
        await client.connect();
    } catch (error) {
        throw new Error(
            `Can't reach postgres at ${admin.host} for integration tests. Start it with \`docker compose up -d postgres\`.`,
            { cause: error },
        );
    }
    try {
        const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
        if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
    } finally {
        await client.end();
    }

    execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
        cwd: PACKAGE_DIR,
        env: { ...process.env, DATABASE_URL: url },
        stdio: "pipe",
    });
}

/** Empties every table between tests. */
export async function truncateAll(db: Db): Promise<void> {
    await db.$executeRaw`TRUNCATE "review", "extracted_value", "extraction_attempt", "document_version", "document" CASCADE`;
}
