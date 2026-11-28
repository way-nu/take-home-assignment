import { ExtractionFailure, type PdfParser } from "@app/core";
import { extractText, getDocumentProxy } from "unpdf";

/** pdf.js names its exceptions; these two come from the file itself, so retrying can't help. */
function classify(err: unknown): unknown {
    const name = err instanceof Error ? err.name : "";
    if (name === "PasswordException") {
        return new ExtractionFailure("encrypted_pdf", "The PDF is password-protected", { cause: err });
    }
    if (name === "InvalidPDFException") {
        return new ExtractionFailure("unreadable_pdf", "The file starts like a PDF but can't be read", { cause: err });
    }
    return err;
}

/** PdfParser on unpdf: every page's text merged into one string, returned exactly as extracted (never trimmed). */
export function createUnpdfParser(): PdfParser {
    return {
        async extractText(pdf) {
            try {
                // unpdf takes ownership of the buffer it's given, so it gets a copy.
                const document = await getDocumentProxy(new Uint8Array(pdf));
                const { text } = await extractText(document, { mergePages: true });
                return text;
            } catch (err) {
                throw classify(err);
            }
        },
    };
}
