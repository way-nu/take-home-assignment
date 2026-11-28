import { describe, expect, it } from "vitest";
import {
    formatBytes,
    formatDate,
    formatWhen,
    formatTimeAgo,
    formatValue,
    formatValueInline,
    groupThousands,
} from "./format";

describe("formatValue", () => {
    it("formats money from its decimal string, with the currency as a unit", () => {
        expect(formatValue("money", { amount: "6126.45", currency: "USD" })).toEqual({
            text: "$6,126.45",
            unit: "USD",
        });
        expect(formatValueInline("money", { amount: "1985.00", currency: "EUR" })).toBe("€1,985.00 EUR");
    });

    it("formats dates without a time zone shift", () => {
        expect(formatValue("date", "2025-11-13")).toEqual({ text: "13 Nov 2025", unit: null });
        expect(formatDate("2025-03-01")).toBe("1 Mar 2025");
    });

    it("formats percents, numbers and gaps", () => {
        expect(formatValueInline("percent", "4.2")).toBe("4.2%");
        expect(formatValueInline("number", 1200)).toBe("1,200");
        expect(formatValueInline("string", null)).toBe("No value");
    });
});

describe("helpers", () => {
    it("groups thousands without touching the fraction", () => {
        expect(groupThousands("1234567.891")).toBe("1,234,567.891");
    });

    it("says how long ago, coarsely", () => {
        const now = Date.parse("2026-01-01T12:00:00Z");
        expect(formatTimeAgo("2026-01-01T11:59:50Z", now)).toBe("just now");
        expect(formatTimeAgo("2026-01-01T11:48:00Z", now)).toBe("12 min ago");
        expect(formatTimeAgo("2025-12-31T11:00:00Z", now)).toBe("yesterday");
    });

    it("formats sizes", () => {
        expect(formatBytes(1741)).toBe("1.7 KB");
    });
});

describe("formatWhen", () => {
    it("shows only the time today, and the date on other days", () => {
        const now = new Date(2026, 10, 28, 18, 0).getTime();
        const today = new Date(2026, 10, 28, 9, 5).toISOString();
        const earlier = new Date(2026, 10, 27, 20, 16).toISOString();
        const lastYear = new Date(2025, 0, 3, 8, 0).toISOString();
        expect(formatWhen(today, now)).not.toMatch(/Nov/);
        expect(formatWhen(earlier, now)).toMatch(/^27 Nov /);
        expect(formatWhen(lastYear, now)).toMatch(/^3 Jan 2025 /);
    });
});
