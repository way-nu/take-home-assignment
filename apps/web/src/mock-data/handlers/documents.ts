import {
    DOC_TYPES,
    DocumentListSchema,
    DocumentViewSchema,
    ERROR_STATUS,
    type ErrorCode,
    MAX_UPLOAD_BYTES,
    NewVersionResponseSchema,
    RetryResponseSchema,
    UploadResponseSchema,
    VersionListSchema,
} from "@app/contracts";
import { ApiError } from "@/services/api-error";
import { delay, scenario, throwIfScenario } from "@/mock-data/control";
import { db, newId, save, type MockVersion } from "@/mock-data/db";
import { advance, documentView, listItems, versionSummaries } from "@/mock-data/simulate";
import { fixtureFor } from "@/mock-data/fixtures/documents";
import type { DocumentsApi } from "@/services/documents/types";

const PDF_MAGIC = "%PDF-";

function fail(code: ErrorCode, detail: string): never {
    throw new ApiError(code, ERROR_STATUS[code], detail);
}

/** Same checks as the API: size first, then the `%PDF-` magic bytes (never the file name or MIME type). */
async function checkPdf(file: File): Promise<void> {
    if (file.size > MAX_UPLOAD_BYTES) fail("file_too_large", "File is larger than 10 MB");
    const head = new Uint8Array(await file.slice(0, PDF_MAGIC.length).arrayBuffer());
    if (String.fromCharCode(...head) !== PDF_MAGIC) fail("not_a_pdf", "File does not start with %PDF-");
}

function titleFrom(fileName: string): string {
    return (
        fileName
            .replace(/\.pdf$/i, "")
            .replace(/[-_.]+/g, " ")
            .trim() || "Untitled document"
    );
}

function queuedVersion(documentId: string, version: number, file: File, fixture: MockVersion["fixture"]): MockVersion {
    const now = Date.now();
    return {
        id: newId(),
        documentId,
        version,
        fileName: file.name,
        fixture,
        status: "queued",
        attempts: 0,
        error: null,
        parsedText: null,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        extractedAt: null,
        phaseStartedAt: now,
    };
}

export const documentsMock: DocumentsApi = {
    async list() {
        await delay();
        throwIfScenario("documents.list");
        if (scenario("documents.list") === "empty") return [];
        advance();
        return DocumentListSchema.parse(listItems());
    },

    async get(id, version) {
        await delay();
        throwIfScenario("documents.get");
        advance();
        return DocumentViewSchema.parse(documentView(id, version));
    },

    async versions(id) {
        await delay();
        advance();
        return VersionListSchema.parse(versionSummaries(id));
    },

    async upload({ type, file, title }) {
        await delay();
        throwIfScenario("documents.upload");
        if (!DOC_TYPES.includes(type)) fail("validation_failed", "type: Invalid option");
        await checkPdf(file);

        const state = db();
        const documentId = `doc-${newId().slice(0, 8)}`;
        const createdAt = new Date().toISOString();
        state.documents.push({ id: documentId, type, title: title ?? titleFrom(file.name), createdAt });
        state.versions.push(queuedVersion(documentId, 1, file, fixtureFor(file.name, type, null)));
        save();
        return UploadResponseSchema.parse({ id: documentId, version: 1, status: "queued" });
    },

    async uploadVersion(id, file) {
        await delay();
        throwIfScenario("documents.uploadVersion");
        advance();
        const state = db();
        const document = state.documents.find((d) => d.id === id);
        if (!document) fail("document_not_found", "No document with that id");
        await checkPdf(file);

        const versions = state.versions.filter((v) => v.documentId === id);
        const superseded: number[] = [];
        for (const version of versions) {
            if (version.status === "queued" || version.status === "extracting") {
                version.status = "superseded";
                version.updatedAt = new Date().toISOString();
                superseded.push(version.version);
            }
        }
        const baseline = versions.filter((v) => v.status === "extracted").sort((a, b) => b.version - a.version)[0];
        const nextNumber = Math.max(...versions.map((v) => v.version)) + 1;
        const fixture = fixtureFor(file.name, document.type, baseline?.fixture ?? null);
        state.versions.push(queuedVersion(id, nextNumber, file, fixture));
        save();
        return NewVersionResponseSchema.parse({
            id,
            version: nextNumber,
            status: "queued",
            supersededVersions: superseded,
        });
    },

    async retry(id) {
        await delay();
        throwIfScenario("documents.retry");
        advance();
        const state = db();
        const versions = state.versions.filter((v) => v.documentId === id);
        if (versions.length === 0) fail("document_not_found", "No document with that id");
        const latest = versions.sort((a, b) => b.version - a.version)[0];
        if (latest?.status !== "failed") fail("not_retryable", "Only failed versions can be retried");
        latest.status = "queued";
        latest.error = null;
        latest.phaseStartedAt = Date.now();
        latest.updatedAt = new Date().toISOString();
        save();
        return RetryResponseSchema.parse({ status: "queued" });
    },
};
