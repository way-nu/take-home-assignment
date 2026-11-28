/**
 * Verbatim evidence search. Both sides are normalised the same way (NFKC, whitespace runs -> one space, trimmed),
 * and a match is mapped back to offsets in the raw text so the UI highlights the exact characters.
 */

interface NormalisedText {
    text: string;
    /** rawIndex[i] = index in the raw text of normalised character i. */
    rawIndex: number[];
}

export function normaliseWithMap(raw: string): NormalisedText {
    let text = "";
    const rawIndex: number[] = [];
    let pendingSpace = false;
    for (let i = 0; i < raw.length; i += 1) {
        const char = raw[i] ?? "";
        if (/\s/.test(char)) {
            pendingSpace = text.length > 0;
            continue;
        }
        if (pendingSpace) {
            text += " ";
            rawIndex.push(i - 1);
            pendingSpace = false;
        }
        for (const piece of char.normalize("NFKC")) {
            text += piece;
            rawIndex.push(i);
        }
    }
    return { text, rawIndex };
}

/** First occurrence of the quote in the text, as [start, end) offsets into the raw text, or null. */
export function findEvidence(rawText: string, quote: string): [number, number] | null {
    const needle = normaliseWithMap(quote).text;
    if (!needle) return null;
    const haystack = normaliseWithMap(rawText);
    const at = haystack.text.indexOf(needle);
    if (at < 0) return null;
    const start = haystack.rawIndex[at];
    const last = haystack.rawIndex[at + needle.length - 1];
    if (start === undefined || last === undefined) return null;
    return [start, last + 1];
}
