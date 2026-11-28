import type { DocType, FieldType } from "./enums";

export interface FieldDef {
    field: string;
    type: FieldType;
    /** One line for the LLM prompt and for reviewers. */
    description: string;
}

/** Expected fields per document type (mirrors fixtures/expected-fields.json). */
export const FIELD_DEFS: Record<DocType, readonly FieldDef[]> = {
    invoice: [
        { field: "invoice_number", type: "string", description: "The invoice's identifier." },
        { field: "issue_date", type: "date", description: "The date the invoice was issued." },
        { field: "due_date", type: "date", description: "The date payment is due." },
        {
            field: "vendor_name",
            type: "string",
            description: "The company issuing the invoice, not the Bill To party.",
        },
        { field: "total_amount", type: "money", description: "The total due, not the subtotal or tax." },
    ],
    lease: [
        { field: "tenant_name", type: "string", description: "The tenant, not the landlord." },
        { field: "monthly_rent", type: "money", description: "The monthly rent, not fees or late charges." },
        { field: "security_deposit", type: "money", description: "The security deposit amount." },
        { field: "lease_start", type: "date", description: "The date the lease term starts." },
        { field: "term_months", type: "number", description: "The lease length in months." },
    ],
    market_report: [
        { field: "report_quarter", type: "string", description: "The reporting period, e.g. Q3 2025." },
        { field: "market_area", type: "string", description: "The market or submarket the report covers." },
        { field: "vacancy_rate", type: "percent", description: "This period's vacancy rate, not a prior one." },
        { field: "average_rent_1br", type: "money", description: "Average rent for one-bedroom units only." },
        { field: "year_over_year_rent_growth", type: "percent", description: "Year-over-year rent growth." },
        { field: "median_household_income", type: "money", description: "Median household income in the area." },
    ],
};

export const DOC_TYPE_LABELS: Record<DocType, string> = {
    invoice: "Invoice",
    lease: "Lease",
    market_report: "Market report",
};
