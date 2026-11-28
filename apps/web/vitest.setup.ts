import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { setExtractionTime, setLatency } from "@/mock-data/control";
import { resetMock } from "@/mock-data";

beforeEach(() => {
    localStorage.clear();
    resetMock();
    setLatency(0);
    setExtractionTime(0);
});

afterEach(() => {
    cleanup();
});
