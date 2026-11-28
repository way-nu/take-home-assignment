import { type ChangeStatus, type FieldValue, normaliseWhitespace, sameValue } from "@app/contracts";

export interface ComparableValue {
    value: FieldValue | null;
    evidence: string | null;
}

/**
 * Carry-over classification. Unchanged = same value AND its proof still holds in the new text, judged by quote text,
 * never by offsets (v2 adds lines, so every offset moves). Typed comparison: "5230.29" == "5,230.29", but 2025-10-14
 * != 2025-11-13. No fuzzy matching.
 */
export function classifyChange(
    previous: ComparableValue | undefined,
    next: ComparableValue,
    newText: string,
): ChangeStatus {
    if (!previous) return "new";
    if (previous.value === null && next.value === null) return "unchanged"; // still a gap
    if (previous.value === null || next.value === null) return "changed"; // appeared or disappeared
    if (!sameValue(previous.value, next.value)) return "changed";
    const oldQuote = normaliseWhitespace(previous.evidence ?? "");
    const sameQuote = oldQuote === normaliseWhitespace(next.evidence ?? "");
    const oldStillThere = oldQuote.length > 0 && normaliseWhitespace(newText).includes(oldQuote);
    return sameQuote || oldStillThere ? "unchanged" : "changed";
}
