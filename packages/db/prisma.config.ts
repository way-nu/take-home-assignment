// Prisma 7 doesn't load .env by itself.
import "dotenv/config";
import { defineConfig } from "prisma/config";

/** Same default as the apps: the compose postgres seen from the host. `prisma generate` never connects. */
const LOCAL_DATABASE_URL = "postgresql://postgres:postgres@localhost:5433/lomi-pdf-extractor";

export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
        seed: "tsx src/seed.ts",
    },
    datasource: {
        url: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL,
    },
});
