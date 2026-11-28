import type { ErrorCode, FieldType } from "@app/contracts";
import { INVALID_CORRECTION_TEXT, REVIEW_ERROR_FALLBACK, REVIEW_ERROR_TEXT } from "@/modules/document-detail/constants";

export function reviewErrorText(code: ErrorCode, type: FieldType): { title: string; body: string } {
    if (code === "invalid_correction") return INVALID_CORRECTION_TEXT[type];
    return REVIEW_ERROR_TEXT[code] ?? REVIEW_ERROR_FALLBACK;
}
