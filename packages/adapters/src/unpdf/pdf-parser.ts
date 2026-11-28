import type { PdfParser } from "@app/core";
import { extractText, getDocumentProxy } from "unpdf";

/** PdfParser on unpdf: every page's text merged into one string, returned exactly as extracted (never trimmed). */
export function createUnpdfParser(): PdfParser {
    return {
        async extractText(pdf) {
            // unpdf takes ownership of the buffer it's given, so it gets a copy.
            const document = await getDocumentProxy(new Uint8Array(pdf));
            const { text } = await extractText(document, { mergePages: true });
            return text;
        },
    };
}
