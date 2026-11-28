"use client";

import { type DocType, FIELD_DEFS, type ErrorCode } from "@app/contracts";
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
    reset: () => void;
}

/** Form state only; the mutation lives in the screen that opens the dialog. */
export function useUploadForm(fixedType: DocType | undefined, pending: boolean): UploadFormState {
    const [type, setType] = useState<DocType | null>(fixedType ?? null);
    const [file, setFile] = useState<File | null>(null);
    return {
        type: fixedType ?? type,
        file,
        setType,
        setFile,
        canSubmit: Boolean((fixedType ?? type) && file && !pending),
        reset: () => {
            setType(fixedType ?? null);
            setFile(null);
        },
    };
}
