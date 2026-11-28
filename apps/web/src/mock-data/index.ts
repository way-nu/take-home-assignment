/**
 * Everything mock lives in this folder: fixtures, error scenarios, the in-memory store, the simulated worker and the
 * handlers that implement the services' DocumentsApi / ValuesApi interfaces. services/index.ts loads it only when the
 * mockApi feature flag is on; delete the folder and the flag and the app runs on the real API alone.
 */
import type { Api } from "@/services";
import { documentsMock } from "@/mock-data/handlers/documents";
import { valuesMock } from "@/mock-data/handlers/values";
import { clearScenarios, resetControl, setExtractionTime, setLatency, setScenario, type MockEndpoint } from "./control";
import { resetDb } from "./db";

export const mockApi: Api = { documents: documentsMock, values: valuesMock };

export interface MockControls {
    setScenario(endpoint: MockEndpoint, name: string): void;
    clearScenarios(): void;
    setLatency(ms: number): void;
    /** How long a version spends extracting (default 2500 ms). */
    setExtractionTime(ms: number): void;
    /** Back to the seed data and default switches. */
    reset(): void;
}

declare global {
    interface Window {
        __mock?: MockControls;
    }
}

export function resetMock(): void {
    resetDb();
    resetControl();
}

/** Exposes the switches to the console and to Playwright as window.__mock. */
export function installMockControls(): void {
    if (typeof window === "undefined") return;
    window.__mock = { setScenario, clearScenarios, setLatency, setExtractionTime, reset: resetMock };
}
