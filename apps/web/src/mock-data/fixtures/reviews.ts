import type { FieldValue } from "@app/contracts";

export interface SeedReview {
    documentId: string;
    field: string;
    action: "approve" | "correct";
    correctedValue: FieldValue | null;
    note: string | null;
}

/** Invoice v1 arrives fully reviewed: four approvals and the vendor's casing corrected (LLD carry-over table). */
export const SEED_REVIEWS: SeedReview[] = [
    ...["invoice_number", "issue_date", "due_date", "total_amount"].map((field): SeedReview => ({
        documentId: "doc-invoice-001",
        field,
        action: "approve",
        correctedValue: null,
        note: null,
    })),
    {
        documentId: "doc-invoice-001",
        field: "vendor_name",
        action: "correct",
        correctedValue: "Meridian Office Supplies LLC",
        note: "Casing as registered",
    },
];
