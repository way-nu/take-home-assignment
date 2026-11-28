import "dotenv/config";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createDb, type Db } from "./client";
import { DocType } from "./generated/client";

interface ManifestVersion {
    version: number;
    file: string;
}

interface ManifestDocument {
    id: string;
    type: string;
    title: string;
    versions: ManifestVersion[];
}

export interface SeedResult {
    documentsCreated: number;
    versionsCreated: number;
}

const DEFAULT_FIXTURES_DIR = path.resolve(import.meta.dirname, "../../../fixtures");

function docType(value: string): DocType {
    if (!Object.values(DocType).includes(value as DocType)) throw new Error(`Unknown doc type in manifest: ${value}`);
    return value as DocType;
}

/**
 * Seeds version 1 of every document in fixtures/documents.json as `queued`, so the worker extracts them like any
 * upload. Idempotent: existing documents and versions are left alone. Later versions (invoice v2) are not seeded;
 * they're for exercising re-extraction by hand.
 */
export async function seed(db: Db, fixturesDir: string = DEFAULT_FIXTURES_DIR): Promise<SeedResult> {
    const manifest = JSON.parse(await readFile(path.join(fixturesDir, "documents.json"), "utf8")) as ManifestDocument[];
    const result: SeedResult = { documentsCreated: 0, versionsCreated: 0 };

    for (const entry of manifest) {
        const first = entry.versions.find((v) => v.version === 1);
        if (!first) continue;
        const pdf = await readFile(path.join(fixturesDir, first.file));

        await db.$transaction(async (tx) => {
            const existing = await tx.document.findUnique({ where: { id: entry.id }, select: { id: true } });
            if (!existing) {
                await tx.document.create({ data: { id: entry.id, type: docType(entry.type), title: entry.title } });
                result.documentsCreated += 1;
            }
            const version = await tx.documentVersion.findFirst({
                where: { documentId: entry.id, version: 1 },
                select: { id: true },
            });
            if (!version) {
                await tx.documentVersion.create({
                    data: {
                        documentId: entry.id,
                        version: 1,
                        fileName: path.basename(first.file),
                        pdf: new Uint8Array(pdf),
                        sha256: createHash("sha256").update(pdf).digest("hex"),
                    },
                });
                result.versionsCreated += 1;
            }
        });
    }
    return result;
}

async function main(): Promise<void> {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    const db = createDb(url);
    try {
        const result = await seed(db, process.env.FIXTURES_DIR ?? DEFAULT_FIXTURES_DIR);
        process.stdout.write(
            `seed: ${result.documentsCreated} documents and ${result.versionsCreated} versions created\n`,
        );
    } finally {
        await db.$disconnect();
    }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
    main().catch((error: unknown) => {
        process.stderr.write(`seed failed: ${error instanceof Error ? error.stack : String(error)}\n`);
        process.exit(1);
    });
}
