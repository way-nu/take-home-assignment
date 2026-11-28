export interface HighlightParts {
    before: string;
    match: string;
    after: string;
}

/**
 * Splits the raw parsed text around an evidence span. Offsets point into the raw text, so this never trims or
 * normalises. Returns null for a missing or out-of-range span (the panel then shows the plain text).
 */
export function splitAtSpan(text: string, span: readonly [number, number] | null): HighlightParts | null {
    if (!span) return null;
    const [start, end] = span;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > text.length) {
        return null;
    }
    return { before: text.slice(0, start), match: text.slice(start, end), after: text.slice(end) };
}
