import { describe, expect, it } from "vitest";
import {
    normaliseDate,
    normaliseMoney,
    normaliseNumber,
    normalisePercent,
    normaliseValue,
    normaliseWhitespace,
    sameValue,
} from "./normalise";

describe("normaliseMoney", () => {
    it.each([
        ["5230.29", { defaultCurrency: "USD" }, { amount: "5230.29", currency: "USD" }],
        ["$5,230.29", {}, { amount: "5230.29", currency: "USD" }],
        ["5,230.29 USD", {}, { amount: "5230.29", currency: "USD" }],
        ["$1,985", {}, { amount: "1985.00", currency: "USD" }],
        ["1985", { defaultCurrency: "EUR" }, { amount: "1985.00", currency: "EUR" }],
    ])("%s -> money", (raw, options, expected) => {
        expect(normaliseMoney(raw, options)).toEqual({ ok: true, value: expected });
    });

    it("rejects text, too many decimals and a missing currency", () => {
        expect(normaliseMoney("about five grand", { defaultCurrency: "USD" }).ok).toBe(false);
        expect(normaliseMoney("$5,230.299").ok).toBe(false);
        expect(normaliseMoney("5230.29").ok).toBe(false);
    });
});

describe("normaliseDate", () => {
    it.each([
        ["2025-03-01", "2025-03-01"],
        ["March 1, 2025", "2025-03-01"],
        ["Mar 1 2025", "2025-03-01"],
        ["1 Mar 2025", "2025-03-01"],
        ["13 November, 2025", "2025-11-13"],
    ])("%s -> %s", (raw, expected) => {
        expect(normaliseDate(raw)).toEqual({ ok: true, value: expected });
    });

    it("rejects a quarter and an impossible day", () => {
        expect(normaliseDate("Q3 2025").ok).toBe(false);
        expect(normaliseDate("2025-02-30").ok).toBe(false);
    });
});

describe("normalisePercent / normaliseNumber", () => {
    it("strips the percent sign and trailing zeros", () => {
        expect(normalisePercent("4.2%")).toEqual({ ok: true, value: "4.2" });
        expect(normalisePercent("3.80 %")).toEqual({ ok: true, value: "3.8" });
        expect(normalisePercent("high").ok).toBe(false);
    });

    it("reads the digits in a written number", () => {
        expect(normaliseNumber("twenty-four (24)")).toEqual({ ok: true, value: 24 });
        expect(normaliseNumber("1,200")).toEqual({ ok: true, value: 1200 });
        expect(normaliseNumber("two dozen").ok).toBe(false);
    });

    it("only accepts whole numbers above zero (number fields are counts)", () => {
        expect(normaliseNumber("24.5").ok).toBe(false);
        expect(normaliseNumber("0").ok).toBe(false);
        expect(normaliseNumber("-3").ok).toBe(false);
        expect(normaliseNumber("24.0")).toEqual({ ok: true, value: 24 });
    });
});

describe("normaliseValue", () => {
    it("trims strings and rejects empty ones", () => {
        expect(normaliseValue("string", "  Meridian Office Supplies LLC ")).toEqual({
            ok: true,
            value: "Meridian Office Supplies LLC",
        });
        expect(normaliseValue("string", "   ").ok).toBe(false);
    });
});

describe("sameValue", () => {
    it("treats $5,230.29 and 5230.29 as equal but not $5,230.28", () => {
        const a = normaliseMoney("$5,230.29");
        const b = normaliseMoney("5230.29", { defaultCurrency: "USD" });
        const c = normaliseMoney("$5,230.28");
        if (!a.ok || !b.ok || !c.ok) throw new Error("fixture did not normalise");
        expect(sameValue(a.value, b.value)).toBe(true);
        expect(sameValue(a.value, c.value)).toBe(false);
    });

    it("compares dates as values and gaps as null", () => {
        expect(sameValue("2025-10-14", "2025-11-13")).toBe(false);
        expect(sameValue(null, null)).toBe(true);
        expect(sameValue(null, "x")).toBe(false);
    });
});

describe("normaliseWhitespace", () => {
    it("joins a quote split across lines", () => {
        expect(normaliseWhitespace("twenty-four (24)\nmonths")).toBe("twenty-four (24) months");
    });
});
