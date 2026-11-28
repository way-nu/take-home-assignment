import { ERROR_STATUS } from "@app/contracts";
import { ApiError } from "@/services/api-error";
import { DOCUMENT_SCENARIOS, EXTRACTION_SCENARIOS, type ScenarioError, VALUE_SCENARIOS } from "./scenarios";

const SCENARIOS = { ...DOCUMENT_SCENARIOS, ...VALUE_SCENARIOS, extraction: EXTRACTION_SCENARIOS };

export type MockEndpoint = keyof typeof SCENARIOS;

const DEFAULT_LATENCY_MS = 300;
const DEFAULT_EXTRACTION_MS = 2500;

interface ControlState {
    latencyMs: number;
    extractionMs: number;
    scenarios: Partial<Record<MockEndpoint, string>>;
}

/** Kept in localStorage so switches survive a full page load (Playwright's page.goto, a manual refresh). */
const STORAGE_KEY = "doc-review.mock-control.v1";

const defaults = (): ControlState => ({
    latencyMs: DEFAULT_LATENCY_MS,
    extractionMs: DEFAULT_EXTRACTION_MS,
    scenarios: {},
});

let cached: ControlState | undefined;

function control(): ControlState {
    if (!cached) {
        try {
            const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
            cached = raw ? { ...defaults(), ...(JSON.parse(raw) as Partial<ControlState>) } : defaults();
        } catch {
            cached = defaults();
        }
    }
    return cached;
}

function persist(): void {
    try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(control()));
    } catch {
        // blocked storage: switches still work until the next page load
    }
}

export function latencyMs(): number {
    return control().latencyMs;
}

export function extractionMs(): number {
    return control().extractionMs;
}

export function setLatency(ms: number): void {
    control().latencyMs = Math.max(0, ms);
    persist();
}

export function setExtractionTime(ms: number): void {
    control().extractionMs = Math.max(0, ms);
    persist();
}

export function setScenario(endpoint: MockEndpoint, name: string): void {
    if (!(name in SCENARIOS[endpoint])) {
        throw new Error(
            `Unknown scenario "${name}" for ${endpoint}. Known: ${Object.keys(SCENARIOS[endpoint]).join(", ")}`,
        );
    }
    control().scenarios[endpoint] = name;
    persist();
}

export function clearScenarios(): void {
    control().scenarios = {};
    persist();
}

export function resetControl(): void {
    cached = defaults();
    try {
        globalThis.localStorage?.removeItem(STORAGE_KEY);
    } catch {
        // ignore
    }
}

export function scenario(endpoint: MockEndpoint): string | undefined {
    return control().scenarios[endpoint];
}

/** Throws the scenario's ApiError when one is set for this endpoint and maps to an error. */
export function throwIfScenario(endpoint: MockEndpoint): void {
    const name = control().scenarios[endpoint];
    if (!name) return;
    const entry: ScenarioError | null | undefined = (SCENARIOS[endpoint] as Record<string, ScenarioError | null>)[name];
    if (entry) throw new ApiError(entry.code, ERROR_STATUS[entry.code], entry.detail);
}

export function delay(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, control().latencyMs));
}
