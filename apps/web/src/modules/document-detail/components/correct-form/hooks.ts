"use client";

import { MAX_NOTE_LENGTH, normaliseValue, type FieldValue, type ValueView } from "@app/contracts";
import { useState } from "react";
import { formatStored, groupThousands } from "@/lib/format";
import { EXAMPLES, TYPE_LABELS } from "./constants";

/** What the input starts with: the value as a person would type it ("$1,985.00", "2025-11-13"). */
export function initialInput(value: ValueView): string {
    const current: FieldValue | null = value.effectiveValue;
    if (current === null) return "";
    if (typeof current === "object") {
        const amount = groupThousands(current.amount);
        return current.currency === "USD" ? `$${amount}` : `${amount} ${current.currency}`;
    }
    if (value.type === "percent") return `${current}%`;
    return String(current);
}

/** The hint under the input: how the value will be stored, or an example when it doesn't parse yet. */
export function previewOf(value: ValueView, raw: string): { text: string; valid: boolean } {
    if (!raw.trim()) return { text: `Example: ${EXAMPLES[value.type]}`, valid: false };
    const defaultCurrency = value.value && typeof value.value === "object" ? value.value.currency : "USD";
    const result = normaliseValue(value.type, raw, { defaultCurrency });
    if (!result.ok)
        return {
            text: `Doesn't look like a ${TYPE_LABELS[value.type].toLowerCase()} yet. Try ${EXAMPLES[value.type]}`,
            valid: false,
        };
    return { text: `${TYPE_LABELS[value.type]}, saved as ${formatStored(result.value)}`, valid: true };
}

export function useCorrectForm(value: ValueView) {
    const [raw, setRaw] = useState(() => initialInput(value));
    const [note, setNote] = useState(value.latestReview?.note ?? "");
    return {
        raw,
        note,
        setRaw,
        setNote: (next: string) => setNote(next.slice(0, MAX_NOTE_LENGTH)),
        preview: previewOf(value, raw),
        canSubmit: raw.trim().length > 0,
    };
}
