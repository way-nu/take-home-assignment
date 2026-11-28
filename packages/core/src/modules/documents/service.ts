import { createHash, randomUUID } from "node:crypto";
import {
    type DocType,
    type DocumentListItem,
    type DocumentView,
    FIELD_DEFS,
    type NewVersionResponse,
    type Progress,
    type RetryResponse,
    type UploadResponse,
    type VersionSummary,
} from "@app/contracts";
import type { Db } from "@app/db";
import { type Actor, SYSTEM_ACTOR } from "../../shared/actor";
import type { Logger } from "../../shared/logger";
import { MAX_DERIVED_TITLE_LENGTH, MAX_UPLOAD_BYTES, PDF_MAGIC } from "./constants";
import { documentNotFound, fileTooLarge, notAPdf, notRetryable, versionNotFound } from "./errors";
import { progressOf, toDocumentView, toListItem, toValueView, toVersionSummary } from "./mappers";
import type { JobQueue } from "./ports";
import { documentsRepository as repo, type DocumentRow, type ValueRow, type VersionRow } from "./repository";

export interface UploadFile {
    fileName: string;
    bytes: Uint8Array;
}

export interface DocumentsServiceDeps {
    db: Db;
    queue: JobQueue;
    logger: Logger;
}

function checkPdf(file: UploadFile): void {
    if (file.bytes.byteLength > MAX_UPLOAD_BYTES) throw fileTooLarge(MAX_UPLOAD_BYTES);
    const head = Buffer.from(file.bytes.subarray(0, PDF_MAGIC.length)).toString("latin1");
    if (head !== PDF_MAGIC) throw notAPdf();
}

/** The original name is only ever shown, never used as a path. */
function safeFileName(name: string): string {
    const base = name.split(/[\\/]/).pop()?.trim() ?? "";
    return base || "document.pdf";
}

function titleFrom(fileName: string): string {
    const title = fileName
        .replace(/\.pdf$/i, "")
        .replace(/[-_.]+/g, " ")
        .trim();
    return (title || "Untitled document").slice(0, MAX_DERIVED_TITLE_LENGTH);
}

function sha256(bytes: Uint8Array): string {
    return createHash("sha256").update(bytes).digest("hex");
}

/** current = what the document points at (moves only when a version finishes); latest = newest version. */
function versionsOf(document: DocumentRow): { current: VersionRow | undefined; latest: VersionRow } {
    const latest = document.versions.at(-1);
    if (!latest) throw new Error(`document ${document.id} has no versions`);
    const current = document.versions.find((v) => v.id === document.currentVersionId);
    return { current, latest };
}

function groupByVersion(values: readonly ValueRow[]): Map<string, ValueRow[]> {
    const groups = new Map<string, ValueRow[]>();
    for (const value of values) groups.set(value.versionId, [...(groups.get(value.versionId) ?? []), value]);
    return groups;
}

function progressFor(version: VersionRow | undefined, byVersion: Map<string, ValueRow[]>): Progress | null {
    if (!version || version.status !== "extracted") return null;
    return progressOf(version.version, byVersion.get(version.id) ?? []);
}

export interface DocumentsService {
    list(): Promise<DocumentListItem[]>;
    get(id: string, version?: number): Promise<DocumentView>;
    versions(id: string): Promise<VersionSummary[]>;
    progress(id: string): Promise<Progress>;
    upload(input: { type: DocType; title?: string } & UploadFile, actor?: Actor): Promise<UploadResponse>;
    /** Throws document_not_found; lets the API reject an unknown id before it reads an upload. */
    assertExists(id: string): Promise<void>;
    uploadVersion(id: string, file: UploadFile, actor?: Actor): Promise<NewVersionResponse>;
    retry(id: string, actor?: Actor): Promise<RetryResponse>;
}

export function createDocumentsService({ db, queue, logger }: DocumentsServiceDeps): DocumentsService {
    /** After commit. A failure here isn't the client's problem: the row is queued and the reconciler re-adds it. */
    async function enqueue(versionId: string): Promise<void> {
        try {
            await queue.enqueueExtraction(versionId);
        } catch (err) {
            logger.warn({ err, versionId }, "enqueue failed; the reconciler will pick the version up");
        }
    }

    async function loadDocument(id: string): Promise<DocumentRow> {
        const document = await repo.findDocument(db, id);
        if (!document) throw documentNotFound(id);
        return document;
    }

    return {
        async list(): Promise<DocumentListItem[]> {
            const documents = await repo.listDocuments(db);
            const picked = documents.map((document) => ({ document, ...versionsOf(document) }));
            const currentIds = picked.flatMap((p) => (p.current ? [p.current.id] : []));
            const byVersion = groupByVersion(await repo.findValues(db, currentIds));
            return picked.map(({ document, current, latest }) =>
                toListItem(document, current, latest, progressFor(current, byVersion)),
            );
        },

        /** `version` defaults to the current version, else the latest (nothing extracted yet). */
        async get(id: string, version?: number): Promise<DocumentView> {
            const document = await loadDocument(id);
            const { current, latest } = versionsOf(document);
            const shown = version ? document.versions.find((v) => v.version === version) : (current ?? latest);
            if (!shown) throw versionNotFound(id, version ?? 0);

            const byVersion = groupByVersion(await repo.findValues(db, [...new Set([shown.id, latest.id])]));
            const rows = byVersion.get(shown.id) ?? [];
            const previous = await repo.findPreviousValues(
                db,
                rows.flatMap((r) => (r.previousValueId ? [r.previousValueId] : [])),
            );
            const previousById = new Map(previous.map((p) => [p.id, p]));
            const carriedIds = [...rows, ...previous].flatMap((r) => {
                const review = r.reviews[0];
                return review?.carriedFromReviewId ? [review.carriedFromReviewId] : [];
            });
            const reviewVersions = await repo.findReviewVersions(db, carriedIds);

            const order = FIELD_DEFS[document.type].map((d) => d.field);
            const values = [...rows]
                .sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field))
                .map((row) =>
                    toValueView(
                        row,
                        row.previousValueId ? previousById.get(row.previousValueId) : undefined,
                        reviewVersions,
                    ),
                );

            return toDocumentView({
                document,
                shown,
                current,
                latest,
                parsedText: shown.status === "extracted" ? await repo.findParsedText(db, shown.id) : null,
                values,
                progress: progressFor(shown, byVersion),
                latestProgress: progressFor(latest, byVersion),
            });
        },

        async versions(id: string): Promise<VersionSummary[]> {
            const document = await loadDocument(id);
            const byVersion = groupByVersion(
                await repo.findValues(
                    db,
                    document.versions.filter((v) => v.status === "extracted").map((v) => v.id),
                ),
            );
            return [...document.versions].reverse().map((v) => toVersionSummary(v, progressFor(v, byVersion)));
        },

        /** Progress of the current version; zeros while nothing has been extracted. */
        async progress(id: string): Promise<Progress> {
            const document = await loadDocument(id);
            const { current, latest } = versionsOf(document);
            const shown = current ?? latest;
            const values = current ? await repo.findValues(db, [current.id]) : [];
            return progressOf(shown.version, values);
        },

        async upload(
            input: { type: DocType; title?: string } & UploadFile,
            actor: Actor = SYSTEM_ACTOR,
        ): Promise<UploadResponse> {
            checkPdf(input);
            const fileName = safeFileName(input.fileName);
            const id = randomUUID();
            const version = await db.$transaction(async (tx) => {
                await repo.createDocument(tx, {
                    id,
                    type: input.type,
                    title: input.title ?? titleFrom(fileName),
                    actorId: actor.id,
                });
                return repo.createVersion(tx, {
                    documentId: id,
                    version: 1,
                    fileName,
                    pdf: new Uint8Array(input.bytes),
                    sha256: sha256(input.bytes),
                    actorId: actor.id,
                });
            });
            await enqueue(version.id);
            return { id, version: 1, status: "queued" };
        },

        async assertExists(id: string): Promise<void> {
            if (!(await repo.documentExists(db, id))) throw documentNotFound(id);
        },

        /** Supersedes anything still queued/extracting; only the newest upload gets extracted. */
        async uploadVersion(id: string, file: UploadFile, actor: Actor = SYSTEM_ACTOR): Promise<NewVersionResponse> {
            const { created, superseded } = await db.$transaction(async (tx) => {
                if (!(await repo.lockDocument(tx, id))) throw documentNotFound(id);
                checkPdf(file);
                const document = await repo.findDocument(tx, id);
                if (!document) throw documentNotFound(id);
                const supersededVersions = await repo.supersedeInFlight(tx, id, actor.id);
                const next = (document.versions.at(-1)?.version ?? 0) + 1;
                const row = await repo.createVersion(tx, {
                    documentId: id,
                    version: next,
                    fileName: safeFileName(file.fileName),
                    pdf: new Uint8Array(file.bytes),
                    sha256: sha256(file.bytes),
                    actorId: actor.id,
                });
                return { created: row, superseded: supersededVersions };
            });
            await enqueue(created.id);
            return { id, version: created.version, status: "queued", supersededVersions: superseded };
        },

        /** Only the latest version, and only when it failed. A second click while it's queued gets a 409. Attempts keep counting. */
        async retry(id: string, actor: Actor = SYSTEM_ACTOR): Promise<RetryResponse> {
            const versionId = await db.$transaction(async (tx) => {
                if (!(await repo.lockDocument(tx, id))) throw documentNotFound(id);
                const document = await repo.findDocument(tx, id);
                if (!document) throw documentNotFound(id);
                const { latest } = versionsOf(document);
                if (latest.status !== "failed") throw notRetryable(latest.status);
                await repo.requeue(tx, latest.id, actor.id);
                return latest.id;
            });
            await enqueue(versionId);
            return { status: "queued" };
        },
    };
}
