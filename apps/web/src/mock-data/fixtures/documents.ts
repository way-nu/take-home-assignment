import type { DocType, FieldValue, Gap } from "@app/contracts";

/**
 * Fixture documents for the mock API, mirroring the expected results in LLD.md. The texts are the fixtures' real parsed text (unpdf,
 * mergePages), so evidence spans and highlighting behave exactly as they will against the API.
 */

export type FixtureKey = "invoice-v1" | "invoice-v2" | "lease-v1" | "report-v1";

export interface FixtureField {
    field: string;
    value: FieldValue | null;
    evidence: string | null;
    gap: Gap | null;
}

export interface Fixture {
    fileName: string;
    parsedText: string;
    fields: FixtureField[];
}

const usd = (amount: string): FieldValue => ({ amount, currency: "USD" });
const found = (field: string, value: FieldValue, evidence: string): FixtureField => ({
    field,
    value,
    evidence,
    gap: null,
});

const INVOICE_V1_TEXT =
    "MERIDIAN OFFICE SUPPLIES LLC\n482 Commerce Way, Suite 210\nEastport, CA 94702\nINVOICE\nInvoice Number: INV-2025-0847\nIssue Date: 2025-09-14\nDue Date: 2025-10-14\nPayment Terms: Net 30\nBill To:\nLomi Labs Inc.\n900 Mission Street, Floor 5\nSan Francisco, CA 94103\nDescription Qty Unit Price Amount\n----------------------------------------------------------------------\nStanding desk, model SD-400 4 $589.00 $2,356.00\nErgonomic chair, model EC-220 4 $412.50 $1,650.00\nMonitor arm, dual, model MA-2 6 $89.00 $534.00\nDelivery and assembly 1 $275.00 $275.00\n----------------------------------------------------------------------\nSubtotal: $4,815.00\nSales Tax (8.625%): $415.29\nTotal Due: $5,230.29\nPlease reference the invoice number on all payments.\nPayments by ACH to the account on file. A late fee of 1.5% per month\napplies to balances outstanding past the due date.";

const INVOICE_V2_TEXT =
    "MERIDIAN OFFICE SUPPLIES LLC\n482 Commerce Way, Suite 210\nEastport, CA 94702\nINVOICE (REVISED)\nInvoice Number: INV-2025-0847\nIssue Date: 2025-09-14\nDue Date: 2025-11-13\nPayment Terms: Net 60\nBill To:\nLomi Labs Inc.\n900 Mission Street, Floor 5\nSan Francisco, CA 94103\nDescription Qty Unit Price Amount\n----------------------------------------------------------------------\nStanding desk, model SD-400 4 $589.00 $2,356.00\nErgonomic chair, model EC-220 6 $412.50 $2,475.00\nMonitor arm, dual, model MA-2 6 $89.00 $534.00\nDelivery and assembly 1 $275.00 $275.00\n----------------------------------------------------------------------\nSubtotal: $5,640.00\nSales Tax (8.625%): $486.45\nTotal Due: $6,126.45\nThis revised invoice supersedes the version issued on 2025-09-14 and\nreflects two additional ergonomic chairs and updated payment terms.\nPlease reference the invoice number on all payments.\nPayments by ACH to the account on file. A late fee of 1.5% per month\napplies to balances outstanding past the due date.";

const LEASE_TEXT =
    'RESIDENTIAL LEASE AGREEMENT (EXCERPT)\nPremises: 1200 Harbor Street, Unit 4B, Eastport, CA 94701\n1. PARTIES. This Lease Agreement is entered into between Harborview\nResidential LP ("Landlord") and Dana Okafor ("Tenant").\n2. TERM. The initial term of this Lease shall be twenty-four (24)\nmonths, commencing on March 1, 2025 and ending on February 28, 2027,\nunless terminated earlier in accordance with this Agreement.\n3. RENT. Tenant shall pay Landlord monthly rent of $2,350.00, due on\nthe first day of each calendar month. Rent received after the fifth\nday of the month is subject to a late charge of $75.00.\n4. SECURITY DEPOSIT. Upon execution of this Agreement, Tenant shall\ndeposit with Landlord the sum of $3,525.00 as a security deposit,\nto be held and disbursed in accordance with applicable law.\n5. UTILITIES. Tenant is responsible for electricity, gas, and\ninternet service. Landlord pays for water, sewer, and refuse\ncollection.\n6. OCCUPANCY. The Premises shall be occupied solely by Tenant and\none additional registered occupant. Subletting requires Landlord\'s\nprior written consent.';

const REPORT_TEXT =
    "EASTPORT RENTAL MARKET REPORT (EXCERPT)\nPrepared by Shoreline Market Analytics\nReporting Period: Q3 2025\nMarket Area: Eastport-Harborview Submarket\nMARKET OVERVIEW\nThe Eastport-Harborview Submarket continued to tighten through the\nthird quarter. The overall vacancy rate declined to 4.2%, down from\n4.9% in the prior quarter, driven by steady absorption of the two\nprojects delivered in late 2024 and no new completions this quarter.\nAverage asking rent for a one-bedroom unit reached $1,985 per month,\na year-over-year increase of 3.8%. Two-bedroom units averaged $2,540\nper month over the same period. Concessions remain limited to\nselect lease-ups, with most stabilized properties offering none.\nSUPPLY\nNo new units were delivered in Q3. One project of 96 units at\nDockside Commons remains under construction, with completion\nexpected in Q2 2026. No additional projects have broken ground\nthis year, suggesting constrained supply through at least 2027.\nOUTLOOK\nShoreline Market Analytics expects vacancy to remain below 5%\nthrough the next four quarters, with rent growth moderating toward\n3% as affordability pressure builds at the upper end of the market.";

export const FIXTURES: Record<FixtureKey, Fixture> = {
    "invoice-v1": {
        fileName: "invoice-001.pdf",
        parsedText: INVOICE_V1_TEXT,
        fields: [
            found("invoice_number", "INV-2025-0847", "Invoice Number: INV-2025-0847"),
            found("issue_date", "2025-09-14", "Issue Date: 2025-09-14"),
            found("due_date", "2025-10-14", "Due Date: 2025-10-14"),
            found("vendor_name", "MERIDIAN OFFICE SUPPLIES LLC", "MERIDIAN OFFICE SUPPLIES LLC"),
            found("total_amount", usd("5230.29"), "Total Due: $5,230.29"),
        ],
    },
    "invoice-v2": {
        fileName: "invoice-001.v2.pdf",
        parsedText: INVOICE_V2_TEXT,
        fields: [
            found("invoice_number", "INV-2025-0847", "Invoice Number: INV-2025-0847"),
            found("issue_date", "2025-09-14", "Issue Date: 2025-09-14"),
            found("due_date", "2025-11-13", "Due Date: 2025-11-13"),
            found("vendor_name", "MERIDIAN OFFICE SUPPLIES LLC", "MERIDIAN OFFICE SUPPLIES LLC"),
            found("total_amount", usd("6126.45"), "Total Due: $6,126.45"),
        ],
    },
    "lease-v1": {
        fileName: "lease-excerpt-001.pdf",
        parsedText: LEASE_TEXT,
        fields: [
            found("tenant_name", "Dana Okafor", 'Dana Okafor ("Tenant")'),
            found("monthly_rent", usd("2350.00"), "monthly rent of $2,350.00"),
            found("security_deposit", usd("3525.00"), "the sum of $3,525.00 as a security deposit"),
            found("lease_start", "2025-03-01", "commencing on March 1, 2025"),
            // The quote spans a line break in the parsed text; matching is whitespace-normalised.
            found("term_months", 24, "twenty-four (24) months"),
        ],
    },
    "report-v1": {
        fileName: "market-report-excerpt-001.pdf",
        parsedText: REPORT_TEXT,
        fields: [
            found("report_quarter", "Q3 2025", "Reporting Period: Q3 2025"),
            found("market_area", "Eastport-Harborview Submarket", "Market Area: Eastport-Harborview Submarket"),
            found("vacancy_rate", "4.2", "vacancy rate declined to 4.2%"),
            found("average_rent_1br", usd("1985.00"), "one-bedroom unit reached $1,985 per month"),
            found("year_over_year_rent_growth", "3.8", "a year-over-year increase of 3.8%"),
            {
                field: "median_household_income",
                value: null,
                evidence: null,
                gap: {
                    code: "NOT_IN_DOCUMENT",
                    reason: "The report covers vacancy and rents but doesn't state a median household income.",
                },
            },
        ],
    },
};

/** Which fixture an upload "extracts": by file name first, else by type (a new version of v1 becomes v2). */
export function fixtureFor(fileName: string, type: DocType, previous: FixtureKey | null): FixtureKey {
    const byName = (Object.keys(FIXTURES) as FixtureKey[]).find((key) => FIXTURES[key].fileName === fileName);
    if (byName) return byName;
    if (previous === "invoice-v1") return "invoice-v2";
    if (previous) return previous;
    return type === "invoice" ? "invoice-v1" : type === "lease" ? "lease-v1" : "report-v1";
}

export interface SeedDocument {
    id: string;
    type: DocType;
    title: string;
    fixture: FixtureKey;
    extractedMinutesAgo: number;
}

/** The three seeded documents, all at v1. Upload invoice-001.v2.pdf to exercise carry-over. */
export const SEED_DOCUMENTS: SeedDocument[] = [
    {
        id: "doc-invoice-001",
        type: "invoice",
        title: "Invoice — Meridian Office Supplies",
        fixture: "invoice-v1",
        extractedMinutesAgo: 60 * 26,
    },
    {
        id: "doc-lease-001",
        type: "lease",
        title: "Lease excerpt — 1200 Harbor Street, Unit 4B",
        fixture: "lease-v1",
        extractedMinutesAgo: 45,
    },
    {
        id: "doc-report-001",
        type: "market_report",
        title: "Market report excerpt — Eastport Rental Market, Q3",
        fixture: "report-v1",
        extractedMinutesAgo: 12,
    },
];
