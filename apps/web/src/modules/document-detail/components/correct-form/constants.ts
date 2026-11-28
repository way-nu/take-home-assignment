import type { FieldType } from "@app/contracts";

export const TYPE_LABELS: Record<FieldType, string> = {
    string: "Text",
    date: "Date",
    money: "Money",
    number: "Number",
    percent: "Percent",
};

export const EXAMPLES: Record<FieldType, string> = {
    string: "Meridian Office Supplies LLC",
    date: "2025-11-13",
    money: "$1,985.00",
    number: "24",
    percent: "4.2%",
};

export const COPY = {
    valueLabel: "Corrected value",
    gapValueLabel: "Value",
    noteLabel: "Note",
    optional: "(optional)",
    explainer: "The extracted value stays on record. Your correction is saved beside it.",
    cancel: "Cancel",
    save: "Save correction",
    saving: "Saving…",
};
