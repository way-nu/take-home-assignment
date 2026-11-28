import {
    type ChangeStatus,
    type DocumentListItem,
    type DocumentView,
    ERROR_STATUS,
    FIELD_DEFS,
    type Progress,
    type Review,
    type ReviewState,
    type ValueView,
    type VersionSummary,
    normaliseWhitespace,
    sameValue,
} from "@app/contracts";
import { ApiError } from "@/services/api-error";
import { FIXTURES, SEED_DOCUMENTS, type FixtureField } from "@/mock-data/fixtures/documents";
import { SEED_REVIEWS } from "@/mock-data/fixtures/reviews";
import { extractionMs, scenario } from "./control";
import { EXTRACTION_FAILURE_ERRORS } from "./scenarios";
import {
    db,
    newId,
    registerSeeder,
    save,
    type MockReview,
    type MockState,
    type MockValue,
    type MockVersion,
} from "./db";

/** How long an upload sits in `queued` before the "worker" claims it. */
const QUEUED_MS = 400;

const iso = (ms: number): string => new Date(ms).toISOString();

function notFound(): never {
    throw new ApiError("document_not_found", ERROR_STATUS.document_not_found, "No document with that id");
}

/** First match of the quote in the raw text, whitespace-insensitive, as offsets into the raw text. */
export function findSpan(text: string, quote: string): [number, number] | null {
    const words = normaliseWhitespace(quote).split(" ").filter(Boolean);
    if (words.length === 0) return null;
    const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
    const match = new RegExp(pattern).exec(text);
    return match ? [match.index, match.index + match[0].length] : null;
}

// ---------- reads over the state ----------

function versionsOf(state: MockState, documentId: string): MockVersion[] {
    return state.versions.filter((v) => v.documentId === documentId).sort((a, b) => a.version - b.version);
}

function latestReviewOf(state: MockState, valueId: string): MockReview | undefined {
    // Reviews are append-only and pushed in order, so the last one wins.
    return state.reviews.filter((r) => r.valueId === valueId).at(-1);
}

function reviewStateOf(review: MockReview | undefined): ReviewState {
    if (!review) return "pending";
    if (review.carriedFromReviewId) return "carried_over";
    return review.action === "approve" ? "approved" : "corrected";
}

function currentVersionOf(state: MockState, documentId: string): MockVersion | undefined {
    return versionsOf(state, documentId)
        .filter((v) => v.status === "extracted")
        .at(-1);
}

/** The latest extracted version before `version`: superseded and failed ones are skipped. */
function baselineOf(state: MockState, documentId: string, version: number): MockVersion | undefined {
    return versionsOf(state, documentId)
        .filter((v) => v.status === "extracted" && v.version < version)
        .at(-1);
}

// ---------- extraction ("the worker") ----------

function classify(previous: MockValue | undefined, next: FixtureField, newText: string): ChangeStatus {
    if (!previous) return "new";
    if (previous.value === null && next.value === null) return "unchanged";
    if (previous.value === null || next.value === null) return "changed";
    if (!sameValue(previous.value, next.value)) return "changed";
    const sameQuote = normaliseWhitespace(previous.evidence ?? "") === normaliseWhitespace(next.evidence ?? "");
    const oldStillThere = normaliseWhitespace(newText).includes(normaliseWhitespace(previous.evidence ?? ""));
    return sameQuote || oldStillThere ? "unchanged" : "changed";
}

/** Writes values + carried reviews + status in one go, like the fenced commit. */
function commitExtraction(state: MockState, version: MockVersion, at: number): void {
    const document = state.documents.find((d) => d.id === version.documentId);
    if (!document) return;
    const fixture = FIXTURES[version.fixture];
    const baseline = baselineOf(state, document.id, version.version);
    const baselineValues = new Map(
        state.values.filter((v) => v.versionId === baseline?.id).map((v) => [v.field, v] as const),
    );

    for (const def of FIELD_DEFS[document.type]) {
        const extracted: FixtureField = fixture.fields.find((f) => f.field === def.field) ?? {
            field: def.field,
            value: null,
            evidence: null,
            gap: { code: "MISSING_FROM_RESPONSE", reason: "The model didn't return this field." },
        };
        const previous = baselineValues.get(def.field);
        const changeStatus = classify(previous, extracted, fixture.parsedText);
        const value: MockValue = {
            id: newId(),
            versionId: version.id,
            field: def.field,
            type: def.type,
            value: extracted.value,
            evidence: extracted.evidence,
            evidenceSpan: extracted.evidence ? findSpan(fixture.parsedText, extracted.evidence) : null,
            gap: extracted.gap,
            changeStatus,
            previousValueId: changeStatus === "changed" ? (previous?.id ?? null) : null,
        };
        state.values.push(value);

        const previousReview = previous ? latestReviewOf(state, previous.id) : undefined;
        if (changeStatus === "unchanged" && previousReview) {
            state.reviews.push({
                id: newId(),
                valueId: value.id,
                action: previousReview.action,
                correctedValue: previousReview.correctedValue,
                note: previousReview.note,
                carriedFromReviewId: previousReview.id,
                createdAt: iso(at),
            });
        }
    }

    version.status = "extracted";
    version.parsedText = fixture.parsedText;
    version.extractedAt = iso(at);
    version.updatedAt = iso(at);
}

function failureErrorOf(name: string | null | undefined): string | null {
    if (!name || !(name in EXTRACTION_FAILURE_ERRORS)) return null;
    return EXTRACTION_FAILURE_ERRORS[name as keyof typeof EXTRACTION_FAILURE_ERRORS];
}

/** Moves every queued/extracting version forward to `now`. Called before every mock read and write. */
export function advance(now: number = Date.now()): void {
    const state = db();
    let changed = false;
    for (const version of state.versions) {
        if (version.status === "queued" && now >= version.phaseStartedAt + QUEUED_MS) {
            version.phaseStartedAt += QUEUED_MS;
            version.status = "extracting";
            version.attempts += 1;
            version.updatedAt = iso(version.phaseStartedAt);
            changed = true;
        }
        if (version.status === "extracting" && scenario("extraction") !== "stuck") {
            const doneAt = version.phaseStartedAt + extractionMs();
            if (now >= doneAt) {
                const failure = failureErrorOf(scenario("extraction"));
                if (failure) {
                    version.status = "failed";
                    version.error = failure;
                    version.updatedAt = iso(doneAt);
                } else {
                    commitExtraction(state, version, doneAt);
                }
                version.phaseStartedAt = doneAt;
                changed = true;
            }
        }
    }
    if (changed) save();
}

// ---------- views (what the API returns) ----------

function reviewView(state: MockState, review: MockReview): Review {
    let carriedFromVersion: number | null = null;
    if (review.carriedFromReviewId) {
        const source = state.reviews.find((r) => r.id === review.carriedFromReviewId);
        const sourceValue = state.values.find((v) => v.id === source?.valueId);
        carriedFromVersion = state.versions.find((v) => v.id === sourceValue?.versionId)?.version ?? null;
    }
    return {
        id: review.id,
        action: review.action,
        correctedValue: review.correctedValue,
        note: review.note,
        carriedFromVersion,
        createdAt: review.createdAt,
    };
}

export function valueView(state: MockState, value: MockValue): ValueView {
    const latest = latestReviewOf(state, value.id);
    const previous = state.values.find((v) => v.id === value.previousValueId);
    const previousReview = previous ? latestReviewOf(state, previous.id) : undefined;
    return {
        id: value.id,
        field: value.field,
        type: value.type,
        value: value.value,
        effectiveValue: latest?.action === "correct" ? latest.correctedValue : value.value,
        evidence: value.evidence,
        evidenceSpan: value.evidenceSpan,
        gap: value.gap,
        changeStatus: value.changeStatus,
        reviewState: reviewStateOf(latest),
        latestReview: latest ? reviewView(state, latest) : null,
        previous: previous
            ? {
                  version: state.versions.find((v) => v.id === previous.versionId)?.version ?? 0,
                  value: previous.value,
                  evidence: previous.evidence,
                  gap: previous.gap,
                  review: previousReview ? reviewView(state, previousReview) : null,
              }
            : null,
    };
}

function progressOf(state: MockState, version: MockVersion): Progress | null {
    if (version.status !== "extracted") return null;
    const progress: Progress = {
        version: version.version,
        pending: 0,
        approved: 0,
        corrected: 0,
        carriedOver: 0,
        gaps: 0,
        total: 0,
    };
    for (const value of state.values.filter((v) => v.versionId === version.id)) {
        const reviewState = reviewStateOf(latestReviewOf(state, value.id));
        progress.total += 1;
        if (reviewState === "pending") {
            if (value.value === null) progress.gaps += 1;
            else progress.pending += 1;
        } else if (reviewState === "carried_over") progress.carriedOver += 1;
        else progress[reviewState] += 1;
    }
    return progress;
}

function summaryOf(state: MockState, version: MockVersion): VersionSummary {
    return {
        version: version.version,
        status: version.status,
        fileName: version.fileName,
        attempts: version.attempts,
        error: version.error,
        createdAt: version.createdAt,
        updatedAt: version.updatedAt,
        extractedAt: version.extractedAt,
        progress: progressOf(state, version),
    };
}

function latestOf(state: MockState, documentId: string): MockVersion {
    return versionsOf(state, documentId).at(-1) ?? notFound();
}

export function listItems(): DocumentListItem[] {
    const state = db();
    return [...state.documents]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((document) => {
            const current = currentVersionOf(state, document.id);
            return {
                id: document.id,
                type: document.type,
                title: document.title,
                currentVersion: current?.version ?? null,
                latest: summaryOf(state, latestOf(state, document.id)),
                progress: current ? progressOf(state, current) : null,
            };
        });
}

export function documentView(documentId: string, versionNumber?: number): DocumentView {
    const state = db();
    const document = state.documents.find((d) => d.id === documentId) ?? notFound();
    const current = currentVersionOf(state, documentId);
    const latest = latestOf(state, documentId);
    const shown = versionNumber
        ? (versionsOf(state, documentId).find((v) => v.version === versionNumber) ?? notFound())
        : (current ?? latest);
    const fieldOrder = FIELD_DEFS[document.type].map((d) => d.field);
    return {
        id: document.id,
        type: document.type,
        title: document.title,
        version: shown.version,
        status: shown.status,
        error: shown.error,
        attempts: shown.attempts,
        updatedAt: shown.updatedAt,
        currentVersion: current?.version ?? null,
        latest: summaryOf(state, latest),
        parsedText: shown.parsedText,
        values: state.values
            .filter((v) => v.versionId === shown.id)
            .sort((a, b) => fieldOrder.indexOf(a.field) - fieldOrder.indexOf(b.field))
            .map((v) => valueView(state, v)),
        progress: progressOf(state, shown),
    };
}

export function versionSummaries(documentId: string): VersionSummary[] {
    const state = db();
    if (!state.documents.some((d) => d.id === documentId)) notFound();
    return versionsOf(state, documentId)
        .reverse()
        .map((v) => summaryOf(state, v));
}

// ---------- seed ----------

/** The three fixture documents at v1, extracted; invoice v1 fully reviewed so uploading v2 shows carry-over. */
export function seedState(now: number = Date.now()): MockState {
    const state: MockState = { documents: [], versions: [], values: [], reviews: [] };
    for (const seed of SEED_DOCUMENTS) {
        const extractedAt = now - seed.extractedMinutesAgo * 60_000;
        const createdAt = extractedAt - 8_000;
        state.documents.push({ id: seed.id, type: seed.type, title: seed.title, createdAt: iso(createdAt) });
        const version: MockVersion = {
            id: newId(),
            documentId: seed.id,
            version: 1,
            fileName: FIXTURES[seed.fixture].fileName,
            fixture: seed.fixture,
            status: "extracting",
            attempts: 1,
            error: null,
            parsedText: null,
            createdAt: iso(createdAt),
            updatedAt: iso(createdAt),
            extractedAt: null,
            phaseStartedAt: extractedAt,
        };
        state.versions.push(version);
        commitExtraction(state, version, extractedAt);
    }
    for (const seed of SEED_REVIEWS) {
        const version = state.versions.find((v) => v.documentId === seed.documentId);
        const value = state.values.find((v) => v.versionId === version?.id && v.field === seed.field);
        if (!value || !version?.extractedAt) continue;
        state.reviews.push({
            id: newId(),
            valueId: value.id,
            action: seed.action,
            correctedValue: seed.correctedValue,
            note: seed.note,
            carriedFromReviewId: null,
            createdAt: iso(Date.parse(version.extractedAt) + 60_000),
        });
    }
    return state;
}

registerSeeder(() => seedState());
