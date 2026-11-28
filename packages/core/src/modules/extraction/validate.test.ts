import { FIELD_DEFS } from "@app/contracts";
import { describe, expect, it } from "vitest";
import { CORRECT_ANSWERS, modelResponse, parsedText, type ScriptedField } from "../../testing";
import { classifyChange } from "./diff";
import { ExtractionFailure } from "./errors";
import { validateExtraction } from "./validate";

const REPORT = "market-report-excerpt-001.pdf";

function validate(file: string, type: keyof typeof FIELD_DEFS, answers: ScriptedField[]) {
    return validateExtraction(modelResponse(answers), FIELD_DEFS[type], parsedText(file));
}

function withAnswer(file: string, override: ScriptedField): ScriptedField[] {
    return (CORRECT_ANSWERS[file] ?? []).map((a) => (a.field === override.field ? override : a));
}

describe("validateExtraction on the fixtures' real text", () => {
    it("accepts the correct answers: typed values, spans on the raw text, and exactly one gap", () => {
        const invoice = validate("invoice-001.pdf", "invoice", CORRECT_ANSWERS["invoice-001.pdf"] ?? []);
        const lease = validate("lease-excerpt-001.pdf", "lease", CORRECT_ANSWERS["lease-excerpt-001.pdf"] ?? []);
        const report = validate(REPORT, "market_report", CORRECT_ANSWERS[REPORT] ?? []);

        expect(Object.fromEntries(invoice.map((v) => [v.field, v.value]))).toEqual({
            invoice_number: "INV-2025-0847",
            issue_date: "2025-09-14",
            due_date: "2025-10-14",
            vendor_name: "MERIDIAN OFFICE SUPPLIES LLC",
            total_amount: { amount: "5230.29", currency: "USD" },
        });
        expect(Object.fromEntries(lease.map((v) => [v.field, v.value]))).toMatchObject({
            monthly_rent: { amount: "2350.00", currency: "USD" },
            lease_start: "2025-03-01", // from the written date "March 1, 2025"
            term_months: 24,
        });
        expect(report.find((v) => v.field === "average_rent_1br")?.value).toEqual({
            amount: "1985.00",
            currency: "USD",
        });

        // The quote crosses a line break in the stored text; the span points at the raw characters.
        const term = lease.find((v) => v.field === "term_months");
        const [start, end] = term?.evidenceSpan ?? [0, 0];
        expect(parsedText("lease-excerpt-001.pdf").slice(start, end)).toBe("twenty-four (24)\nmonths");

        const gaps = [...invoice, ...lease, ...report].filter((v) => v.gap);
        expect(gaps.map((g) => [g.field, g.gap?.code])).toEqual([["median_household_income", "NOT_IN_DOCUMENT"]]);
        expect(gaps[0]?.gap?.reason).toContain("median household income");
    });

    it("turns the model's mistakes into gaps instead of values", () => {
        const madeUp = validate(
            REPORT,
            "market_report",
            withAnswer(REPORT, {
                field: "median_household_income",
                value: "78500",
                currency: "USD",
                evidence: "median household income of $78,500",
            }),
        );
        const lastQuarter = validate(
            REPORT,
            "market_report",
            withAnswer(REPORT, {
                field: "vacancy_rate",
                value: "4.9",
                evidence: "vacancy rate declined to 4.2%",
            }),
        );
        const subtotal = validate(
            "invoice-001.pdf",
            "invoice",
            withAnswer("invoice-001.pdf", {
                field: "total_amount",
                value: "4815.00",
                currency: "USD",
                evidence: "Total Due: $5,230.29",
            }),
        );
        const quarterAsDate = validate(
            "invoice-001.pdf",
            "invoice",
            withAnswer("invoice-001.pdf", {
                field: "issue_date",
                value: "Q3 2025",
                evidence: "Issue Date: 2025-09-14",
            }),
        );
        const noQuote = validate(
            "invoice-001.pdf",
            "invoice",
            withAnswer("invoice-001.pdf", {
                field: "vendor_name",
                value: "Meridian",
                evidence: null,
            }),
        );
        const skipped = validate(
            "invoice-001.pdf",
            "invoice",
            (CORRECT_ANSWERS["invoice-001.pdf"] ?? []).filter((a) => a.field !== "due_date"),
        );

        const codeOf = (values: ReturnType<typeof validate>, field: string) =>
            values.find((v) => v.field === field)?.gap?.code;
        expect(codeOf(madeUp, "median_household_income")).toBe("EVIDENCE_NOT_FOUND");
        expect(codeOf(lastQuarter, "vacancy_rate")).toBe("VALUE_NOT_IN_EVIDENCE");
        expect(codeOf(subtotal, "total_amount")).toBe("VALUE_NOT_IN_EVIDENCE");
        expect(codeOf(quarterAsDate, "issue_date")).toBe("UNPARSEABLE_VALUE");
        expect(codeOf(noQuote, "vendor_name")).toBe("NO_EVIDENCE");
        // A skipped field still gets a row, so every expected field reaches the reviewer.
        expect(skipped).toHaveLength(5);
        expect(codeOf(skipped, "due_date")).toBe("MISSING_FROM_RESPONSE");
    });

    it("fails the whole run when the response is unusable", () => {
        const fields = FIELD_DEFS.invoice;
        expect(() => validateExtraction("not json", fields, "x")).toThrow(ExtractionFailure);
        expect(() => validateExtraction('{"values": []}', fields, "x")).toThrow(/expected shape/);
    });
});

describe("classifyChange: invoice v1 -> v2", () => {
    const v1 = validate("invoice-001.pdf", "invoice", CORRECT_ANSWERS["invoice-001.pdf"] ?? []);
    const v2Text = parsedText("invoice-001.v2.pdf");

    function changes(v2Answers: ScriptedField[]) {
        const v2 = validateExtraction(modelResponse(v2Answers), FIELD_DEFS.invoice, v2Text);
        return Object.fromEntries(
            v2.map((value) => [
                value.field,
                classifyChange(
                    v1.find((p) => p.field === value.field),
                    value,
                    v2Text,
                ),
            ]),
        );
    }

    it("flags only due_date and total_amount, even when issue_date is quoted from the new sentence", () => {
        expect(changes(CORRECT_ANSWERS["invoice-001.v2.pdf"] ?? [])).toEqual({
            invoice_number: "unchanged",
            issue_date: "unchanged",
            due_date: "changed",
            vendor_name: "unchanged",
            total_amount: "changed",
        });
        const quotedElsewhere = withAnswer("invoice-001.v2.pdf", {
            field: "issue_date",
            value: "2025-09-14",
            evidence: "supersedes the version issued on 2025-09-14",
        });
        expect(changes(quotedElsewhere).issue_date).toBe("unchanged");
    });

    it("treats a gap in both versions as unchanged and a value appearing as changed", () => {
        expect(classifyChange({ value: null, evidence: null }, { value: null, evidence: null }, "")).toBe("unchanged");
        expect(classifyChange({ value: null, evidence: null }, { value: "x", evidence: "x" }, "x")).toBe("changed");
        expect(classifyChange(undefined, { value: "x", evidence: "x" }, "x")).toBe("new");
    });
});
