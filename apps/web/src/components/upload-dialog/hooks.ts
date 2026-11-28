"use client";

import { type DocType, FIELD_DEFS, MAX_UPLOAD_BYTES, type ErrorCode } from "@app/contracts";
import { useState } from "react";
import { FALLBACK_ERROR, UPLOAD_ERROR_TEXT, type ErrorText } from "./constants";

export function uploadErrorText(code: ErrorCode | null): ErrorText | null {
    if (!code) return null;
    return UPLOAD_ERROR_TEXT[code] ?? FALLBACK_ERROR;
}

export function fieldCount(type: DocType): number {
    return FIELD_DEFS[type].length;
}

export interface UploadFormState {
    type: DocType | null;
    file: File | null;
    setType: (type: DocType) => void;
    setFile: (file: File | null) => void;
    canSubmit: boolean;
    /** Caught before uploading: a file over the limit never leaves the browser. */
    clientError: ErrorCode | null;
    reset: () => void;
}

/** Form state only; the mutation lives in the screen that opens the dialog. */
export function useUploadForm(fixedType: DocType | undefined, pending: boolean): UploadFormState {
    const [type, setType] = useState<DocType | null>(fixedType ?? null);
    const [file, setFile] = useState<File | null>(null);
    const clientError: ErrorCode | null = file && file.size > MAX_UPLOAD_BYTES ? "file_too_large" : null;
    return {
        type: fixedType ?? type,
        file,
        setType,
        setFile,
        canSubmit: Boolean((fixedType ?? type) && file && !pending && !clientError),
        clientError,
        reset: () => {
            setType(fixedType ?? null);
            setFile(null);
        },
    };
}
