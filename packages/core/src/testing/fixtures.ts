import { readFileSync } from "node:fs";
import path from "node:path";

/** unpdf's text for each fixture PDF (mergePages: true), as the worker stores it in parsed_text. */
const texts = JSON.parse(readFileSync(path.join(import.meta.dirname, "parsed-texts.json"), "utf8")) as Record<
    string,
    string
>;

export function parsedText(fileName: string): string {
    const text = texts[fileName];
    if (text === undefined) throw new Error(`no parsed text for ${fileName}`);
    return text;
}

export interface ScriptedField {
    field: string;
    value: string | null;
    evidence: string | null;
    currency?: string | null;
    gap_reason?: string | null;
}

/** A model response in the exact shape Gemini is asked for. */
export function modelResponse(fields: ScriptedField[]): string {
    return JSON.stringify({
        fields: fields.map((f) => ({
            field: f.field,
            found: f.value !== null,
            value: f.value,
            currency: f.currency ?? null,
            evidence: f.evidence,
            gap_reason: f.gap_reason ?? null,
        })),
    });
}

/** Correct answers for every fixture (LLD "Expected results on the fixtures"). */
export const CORRECT_ANSWERS: Record<string, ScriptedField[]> = {
    "invoice-001.pdf": [
        { field: "invoice_number", value: "INV-2025-0847", evidence: "Invoice Number: INV-2025-0847" },
        { field: "issue_date", value: "2025-09-14", evidence: "Issue Date: 2025-09-14" },
        { field: "due_date", value: "2025-10-14", evidence: "Due Date: 2025-10-14" },
        { field: "vendor_name", value: "MERIDIAN OFFICE SUPPLIES LLC", evidence: "MERIDIAN OFFICE SUPPLIES LLC" },
        { field: "total_amount", value: "5230.29", currency: "USD", evidence: "Total Due: $5,230.29" },
    ],
    "invoice-001.v2.pdf": [
        { field: "invoice_number", value: "INV-2025-0847", evidence: "Invoice Number: INV-2025-0847" },
        { field: "issue_date", value: "2025-09-14", evidence: "Issue Date: 2025-09-14" },
        { field: "due_date", value: "2025-11-13", evidence: "Due Date: 2025-11-13" },
        { field: "vendor_name", value: "MERIDIAN OFFICE SUPPLIES LLC", evidence: "MERIDIAN OFFICE SUPPLIES LLC" },
        { field: "total_amount", value: "6126.45", currency: "USD", evidence: "Total Due: $6,126.45" },
    ],
    "lease-excerpt-001.pdf": [
        { field: "tenant_name", value: "Dana Okafor", evidence: 'Dana Okafor ("Tenant")' },
        { field: "monthly_rent", value: "2350.00", currency: "USD", evidence: "monthly rent of $2,350.00" },
        {
            field: "security_deposit",
            value: "3525.00",
            currency: "USD",
            evidence: "the sum of $3,525.00 as a security deposit",
        },
        { field: "lease_start", value: "2025-03-01", evidence: "commencing on March 1, 2025" },
        { field: "term_months", value: "24", evidence: "twenty-four (24) months" },
    ],
    "market-report-excerpt-001.pdf": [
        { field: "report_quarter", value: "Q3 2025", evidence: "Reporting Period: Q3 2025" },
        {
            field: "market_area",
            value: "Eastport-Harborview Submarket",
            evidence: "Market Area: Eastport-Harborview Submarket",
        },
        { field: "vacancy_rate", value: "4.2", evidence: "vacancy rate declined to 4.2%" },
        {
            field: "average_rent_1br",
            value: "1985",
            currency: "USD",
            evidence: "one-bedroom unit reached $1,985 per month",
        },
        { field: "year_over_year_rent_growth", value: "3.8", evidence: "a year-over-year increase of 3.8%" },
        {
            field: "median_household_income",
            value: null,
            evidence: null,
            gap_reason: "The report covers rents and vacancy but doesn't state a median household income.",
        },
    ],
};

/** Which fixture a prompt is about, from text only that fixture contains. */
export function fixtureFileFor(text: string): string {
    if (text.includes("INVOICE (REVISED)")) return "invoice-001.v2.pdf";
    if (text.includes("INVOICE")) return "invoice-001.pdf";
    if (text.includes("RESIDENTIAL LEASE")) return "lease-excerpt-001.pdf";
    if (text.includes("RENTAL MARKET REPORT")) return "market-report-excerpt-001.pdf";
    throw new Error("prompt isn't about a known fixture");
}

/** A scripted model that answers every fixture correctly, as a real model ideally would. */
export function correctAnswerFor(prompt: { user: string }): string {
    return modelResponse(CORRECT_ANSWERS[fixtureFileFor(prompt.user)] ?? []);
}
