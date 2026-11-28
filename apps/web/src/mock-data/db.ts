import type { ChangeStatus, DocType, FieldType, FieldValue, Gap, ReviewAction, VersionStatus } from "@app/contracts";
import type { FixtureKey } from "@/mock-data/fixtures/documents";

export interface MockDocument {
    id: string;
    type: DocType;
    title: string;
    createdAt: string;
}

export interface MockVersion {
    id: string;
    documentId: string;
    version: number;
    fileName: string;
    fixture: FixtureKey;
    status: VersionStatus;
    attempts: number;
    error: string | null;
    parsedText: string | null;
    createdAt: string;
    updatedAt: string;
    extractedAt: string | null;
    /** When the current status began (epoch ms); drives queued -> extracting -> extracted. */
    phaseStartedAt: number;
}

export interface MockValue {
    id: string;
    versionId: string;
    field: string;
    type: FieldType;
    value: FieldValue | null;
    evidence: string | null;
    evidenceSpan: [number, number] | null;
    gap: Gap | null;
    changeStatus: ChangeStatus;
    previousValueId: string | null;
}

export interface MockReview {
    id: string;
    valueId: string;
    action: ReviewAction;
    correctedValue: FieldValue | null;
    note: string | null;
    carriedFromReviewId: string | null;
    createdAt: string;
}

export interface MockState {
    documents: MockDocument[];
    versions: MockVersion[];
    values: MockValue[];
    reviews: MockReview[];
}

const STORAGE_KEY = "doc-review.mock-db.v1";

let state: MockState | undefined;
let seeder: (() => MockState) | undefined;

/** The seed lives in simulate.ts (it runs extraction); it registers itself here to avoid an import cycle. */
export function registerSeeder(seed: () => MockState): void {
    seeder = seed;
}

function readStorage(): MockState | undefined {
    try {
        const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
        return raw ? (JSON.parse(raw) as MockState) : undefined;
    } catch {
        return undefined;
    }
}

export function db(): MockState {
    if (!state) {
        if (!seeder) throw new Error("mock db used before a seeder was registered");
        state = readStorage() ?? seeder();
        save();
    }
    return state;
}

/** Persist so a reload keeps uploads and reviews (handy for manual testing). */
export function save(): void {
    try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // storage full or blocked: the in-memory state still works for this tab
    }
}

export function resetDb(): void {
    state = undefined;
    try {
        globalThis.localStorage?.removeItem(STORAGE_KEY);
    } catch {
        // ignore
    }
}

export function newId(): string {
    return globalThis.crypto.randomUUID();
}
