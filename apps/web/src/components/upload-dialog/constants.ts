import type { ErrorCode } from "@app/contracts";

export interface ErrorText {
    title: string;
    body: string;
}

/** Friendly text per API error code an upload can return. Raw server text is never shown. */
export const UPLOAD_ERROR_TEXT: Partial<Record<ErrorCode, ErrorText>> = {
    not_a_pdf: { title: "That file isn't a PDF.", body: "Pick a .pdf file and try again." },
    file_too_large: { title: "File is too large.", body: "PDFs can be up to 10 MB." },
    validation_failed: { title: "Something's missing.", body: "Pick a document type and a PDF, then try again." },
    document_not_found: { title: "This document no longer exists.", body: "Go back to the list and try again." },
    service_unavailable: {
        title: "The server is having trouble.",
        body: "The server is having trouble reaching its database. Try again in a moment.",
    },
};

export const FALLBACK_ERROR: ErrorText = {
    title: "Upload failed.",
    body: "Something went wrong on our side. Try again in a moment.",
};

export const COPY = {
    newTitle: "Upload document",
    newDescription: "Pick the type so we know which fields to extract.",
    versionTitle: "Upload new version",
    versionDescription: "Values whose evidence didn't change keep their reviews.",
    typeLegend: "Document type",
    fileLabel: "PDF file",
    hint: "PDF only, up to 10 MB. Extraction runs in the background, you can close this right away.",
    cancel: "Cancel",
    submit: "Upload and extract",
    submitting: "Uploading…",
};
