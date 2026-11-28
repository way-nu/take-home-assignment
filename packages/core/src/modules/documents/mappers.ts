import {
    type DocumentListItem,
    type DocumentView,
    FieldValueSchema,
    type FieldValue,
    type Gap,
    GapCodeSchema,
    type Progress,
    type Review,
    type ReviewState,
    type ValueView,
    type VersionSummary,
} from "@app/contracts";
import type { DocumentRow, PreviousValueRow, ReviewRow, ValueRow, VersionRow } from "./repository";

/** JSON column -> typed value. Parsed, never cast: a bad row fails here instead of reaching the client. */
function fieldValue(json: unknown): FieldValue | null {
    return json === null || json === undefined ? null : FieldValueSchema.parse(json);
}

function gapOf(row: Pick<ValueRow, "gapCode" | "gapReason">): Gap | null {
    return row.gapCode ? { code: GapCodeSchema.parse(row.gapCode), reason: row.gapReason ?? "" } : null;
}

/** No review: pending (gaps too). A copied review: carried over. Otherwise the action. */
export function reviewStateOf(review: Pick<ReviewRow, "action" | "carriedFromReviewId"> | undefined): ReviewState {
    if (!review) return "pending";
    if (review.carriedFromReviewId) return "carried_over";
    return review.action === "approve" ? "approved" : "corrected";
}

/** Buckets don't overlap: unreviewed gaps count as `gaps`, not `pending`. */
export function progressOf(version: number, values: readonly ValueRow[]): Progress {
    const progress: Progress = {
        version,
        pending: 0,
        approved: 0,
        corrected: 0,
        carriedOver: 0,
        gaps: 0,
        total: values.length,
    };
    for (const value of values) {
        const state = reviewStateOf(value.reviews[0]);
        if (state === "pending") {
            if (value.value === null) progress.gaps += 1;
            else progress.pending += 1;
        } else if (state === "carried_over") progress.carriedOver += 1;
        else progress[state] += 1;
    }
    return progress;
}

export function toVersionSummary(row: VersionRow, progress: Progress | null): VersionSummary {
    return {
        version: row.version,
        status: row.status,
        fileName: row.fileName,
        attempts: row.attempts,
        error: row.error,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        extractedAt: row.extractedAt?.toISOString() ?? null,
        progress,
    };
}

function toReview(row: ReviewRow, reviewVersions: ReadonlyMap<string, number>): Review {
    return {
        id: row.id,
        action: row.action,
        correctedValue: fieldValue(row.correctedValue),
        note: row.note,
        carriedFromVersion: row.carriedFromReviewId ? (reviewVersions.get(row.carriedFromReviewId) ?? null) : null,
        createdAt: row.createdAt.toISOString(),
    };
}

export function toValueView(
    row: ValueRow,
    previous: PreviousValueRow | undefined,
    reviewVersions: ReadonlyMap<string, number>,
): ValueView {
    const latest = row.reviews[0];
    const value = fieldValue(row.value);
    const previousReview = previous?.reviews[0];
    return {
        id: row.id,
        field: row.field,
        type: row.fieldType,
        value,
        effectiveValue: latest?.action === "correct" ? fieldValue(latest.correctedValue) : value,
        evidence: row.evidence,
        evidenceSpan:
            row.evidenceStart !== null && row.evidenceEnd !== null ? [row.evidenceStart, row.evidenceEnd] : null,
        gap: gapOf(row),
        changeStatus: row.changeStatus,
        reviewState: reviewStateOf(latest),
        latestReview: latest ? toReview(latest, reviewVersions) : null,
        previous: previous
            ? {
                  version: previous.version.version,
                  value: fieldValue(previous.value),
                  evidence: previous.evidence,
                  gap: gapOf(previous),
                  review: previousReview ? toReview(previousReview, reviewVersions) : null,
              }
            : null,
    };
}

/** A title for the list when none was given: the file name without its extension. */
export function titleOf(document: Pick<DocumentRow, "title" | "versions">): string {
    return document.title ?? document.versions[0]?.fileName.replace(/\.pdf$/i, "") ?? "Untitled document";
}

export function toListItem(
    document: DocumentRow,
    current: VersionRow | undefined,
    latest: VersionRow,
    progress: Progress | null,
): DocumentListItem {
    return {
        id: document.id,
        type: document.type,
        title: titleOf(document),
        currentVersion: current?.version ?? null,
        latest: toVersionSummary(latest, latest.id === current?.id ? progress : null),
        progress,
    };
}

export function toDocumentView(input: {
    document: DocumentRow;
    shown: VersionRow;
    current: VersionRow | undefined;
    latest: VersionRow;
    parsedText: string | null;
    values: ValueView[];
    progress: Progress | null;
    latestProgress: Progress | null;
}): DocumentView {
    const { document, shown, current, latest } = input;
    return {
        id: document.id,
        type: document.type,
        title: titleOf(document),
        version: shown.version,
        status: shown.status,
        error: shown.error,
        attempts: shown.attempts,
        updatedAt: shown.updatedAt.toISOString(),
        currentVersion: current?.version ?? null,
        latest: toVersionSummary(latest, input.latestProgress),
        parsedText: input.parsedText,
        values: input.values,
        progress: input.progress,
    };
}
