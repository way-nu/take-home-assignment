import {
    type FieldDef,
    type FieldType,
    type FieldValue,
    type Gap,
    type GapCode,
    normaliseDate,
    normaliseValue,
    normaliseWhitespace,
} from "@app/contracts";
import { ExtractionFailure } from "./errors";
import { findEvidence } from "./evidence";
import { type ModelOutput, outputSchema } from "./prompt";

/** One expected field after validation: a value backed by a verbatim quote, or a gap with a code and reason. */
export interface ValidatedValue {
    field: string;
    type: FieldType;
    value: FieldValue | null;
    evidence: string | null;
    evidenceSpan: [number, number] | null;
    gap: Gap | null;
}

const GAP_REASONS: Record<Exclude<GapCode, "NOT_IN_DOCUMENT">, string> = {
    MISSING_FROM_RESPONSE: "The model didn't return this field.",
    NO_EVIDENCE: "The model gave a value without a quote to check it against.",
    EVIDENCE_NOT_FOUND: "The model's quote isn't in the document text, so the value can't be trusted.",
    UNPARSEABLE_VALUE: "The value couldn't be read as this field's type.",
    VALUE_NOT_IN_EVIDENCE: "The quote is real but doesn't contain this value.",
};

function gap(def: FieldDef, code: GapCode, reason?: string | null): ValidatedValue {
    const fallback = code === "NOT_IN_DOCUMENT" ? "The model found no value for this field." : GAP_REASONS[code];
    return {
        field: def.field,
        type: def.type,
        value: null,
        evidence: null,
        evidenceSpan: null,
        gap: { code, reason: reason?.trim() || fallback },
    };
}

/** "5,230.29" -> "5230.29", "1985.00" -> "1985", "4.20" -> "4.2". */
function canonicalNumber(text: string): string {
    let n = text.replace(/,/g, "");
    if (n.includes(".")) n = n.replace(/0+$/, "").replace(/\.$/, "");
    return n.replace(/^0+(?=\d)/, "");
}

function numbersIn(text: string): string[] {
    return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(canonicalNumber);
}

const WRITTEN_DATE = /[A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [A-Za-z]{3,9}\.?,? \d{4}/g;

function datesIn(text: string): string[] {
    const iso = text.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
    const written = (text.match(WRITTEN_DATE) ?? []).flatMap((w) => {
        const parsed = normaliseDate(w);
        return parsed.ok && typeof parsed.value === "string" ? [parsed.value] : [];
    });
    return [...iso, ...written];
}

/** Check 7: the value has to be in its own quote (catches "real quote, wrong number"). */
function backedByEvidence(type: FieldType, value: FieldValue, evidence: string): boolean {
    const text = normaliseWhitespace(evidence);
    switch (type) {
        case "money":
            return typeof value === "object" && numbersIn(text).includes(canonicalNumber(value.amount));
        case "number":
        case "percent":
            return numbersIn(text).includes(canonicalNumber(String(value)));
        case "date":
            return datesIn(text).includes(String(value));
        case "string":
            return text.toLowerCase().includes(normaliseWhitespace(String(value)).toLowerCase());
    }
}

function parseOutput(raw: string, fields: readonly FieldDef[]): ModelOutput {
    let json: unknown;
    try {
        json = JSON.parse(raw);
    } catch (cause) {
        throw new ExtractionFailure("llm_bad_output", "The model's response isn't valid JSON", { cause });
    }
    const parsed = outputSchema(fields.map((f) => f.field)).safeParse(json);
    if (!parsed.success) {
        throw new ExtractionFailure("llm_bad_output", "The model's response doesn't match the expected shape", {
            cause: parsed.error,
        });
    }
    return parsed.data;
}

/**
 * Turns the model's answer into one row per expected field. Nothing is stored as a value unless its quote is found
 * verbatim (whitespace-normalised) in this version's text and the value is backed by that quote; everything else is a
 * gap with a code and reason, never dropped. Throws ExtractionFailure only when the response as a whole is unusable.
 */
export function validateExtraction(raw: string, fields: readonly FieldDef[], parsedText: string): ValidatedValue[] {
    const output = parseOutput(raw, fields);
    return fields.map((def) => {
        const entry = output.fields.find((f) => f.field === def.field); // first one wins
        if (!entry) return gap(def, "MISSING_FROM_RESPONSE");
        if (!entry.found || entry.value === null || !entry.value.trim()) {
            return gap(def, "NOT_IN_DOCUMENT", entry.gap_reason);
        }
        if (!entry.evidence?.trim()) return gap(def, "NO_EVIDENCE");

        const span = findEvidence(parsedText, entry.evidence);
        if (!span) return gap(def, "EVIDENCE_NOT_FOUND");

        const raw = def.type === "money" && entry.currency ? `${entry.value} ${entry.currency}` : entry.value;
        const defaultCurrency = entry.evidence.includes("$") ? "USD" : undefined;
        const normalised = normaliseValue(def.type, raw, { defaultCurrency });
        if (!normalised.ok) return gap(def, "UNPARSEABLE_VALUE");
        if (!backedByEvidence(def.type, normalised.value, entry.evidence)) return gap(def, "VALUE_NOT_IN_EVIDENCE");

        return {
            field: def.field,
            type: def.type,
            value: normalised.value,
            evidence: entry.evidence,
            evidenceSpan: span,
            gap: null,
        };
    });
}
