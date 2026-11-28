"use client";

import {
    MAX_CORRECTION_LENGTH,
    MAX_NOTE_LENGTH,
    normaliseValue,
    type FieldValue,
    type ValueView,
} from "@app/contracts";
import { useState } from "react";
import { formatStored, groupThousands } from "@/lib/format";
import { EXAMPLES, TYPE_LABELS, TYPE_NOUNS } from "./constants";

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
            text: `Doesn't look like ${TYPE_NOUNS[value.type]} yet. Try ${EXAMPLES[value.type]}`,
            valid: false,
        };
    return { text: `${TYPE_LABELS[value.type]}, saved as ${formatStored(result.value)}`, valid: true };
}

interface Draft {
    raw: string;
    note: string;
}

/**
 * `draft`: what was typed before the form remounted (a newer version finished and the reviewer moved to it).
 * `onChange` keeps the screen's copy of the draft current.
 */
export function useCorrectForm(value: ValueView, draft: Draft | null, onChange: (raw: string, note: string) => void) {
    const [raw, setRaw] = useState(() => draft?.raw ?? initialInput(value));
    const [note, setNote] = useState(() => draft?.note ?? value.latestReview?.note ?? "");
    return {
        raw,
        note,
        maxLength: MAX_CORRECTION_LENGTH,
        noteMaxLength: MAX_NOTE_LENGTH,
        setRaw: (next: string) => {
            const clipped = next.slice(0, MAX_CORRECTION_LENGTH);
            setRaw(clipped);
            onChange(clipped, note);
        },
        setNote: (next: string) => {
            const clipped = next.slice(0, MAX_NOTE_LENGTH);
            setNote(clipped);
            onChange(raw, clipped);
        },
        preview: previewOf(value, raw),
        canSubmit: raw.trim().length > 0,
    };
}
