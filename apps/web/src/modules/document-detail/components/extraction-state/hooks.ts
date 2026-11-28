"use client";

import type { DocumentView } from "@app/contracts";
import { useEffect, useState } from "react";
import { isInProgress } from "@/hooks/use-poll-interval";
import {
    FILE_FAILURE_FALLBACK,
    FILE_FAILURE_TEXT,
    RETRY_FAILURE_TEXT,
    SLOW_CHECK_INTERVAL_MS,
    SLOW_EXTRACTION_MS,
} from "@/modules/document-detail/constants";
import { failureCodeOf, isFileFailure } from "@/modules/document-detail/hooks";

export interface FailureCopy {
    title: string;
    body: string;
    /** A file problem: Retry stays available but isn't the suggested action. */
    fileProblem: boolean;
}

/** Headline and advice for a failed version, from the code in its error. The raw error only goes in the meta line. */
export function failureCopyOf(view: DocumentView): FailureCopy {
    if (isFileFailure(view.error)) {
        const code = failureCodeOf(view.error) ?? "";
        return { ...(FILE_FAILURE_TEXT[code] ?? FILE_FAILURE_FALLBACK), fileProblem: true };
    }
    return { ...RETRY_FAILURE_TEXT, fileProblem: false };
}

/**
 * Queued or extracting with no change for SLOW_EXTRACTION_MS. A live worker extends its lease (which touches
 * `updatedAt`) while it waits on the model, so this mostly means no worker has it: the reconciler will requeue it.
 */
export function isSlow(view: Pick<DocumentView, "status" | "updatedAt">, now: number): boolean {
    return isInProgress(view.status) && now - Date.parse(view.updatedAt) > SLOW_EXTRACTION_MS;
}

export function useIsSlow(view: Pick<DocumentView, "status" | "updatedAt">): boolean {
    const [now, setNow] = useState(() => Date.now());
    const inProgress = isInProgress(view.status);
    useEffect(() => {
        if (!inProgress) return;
        const timer = setInterval(() => setNow(Date.now()), SLOW_CHECK_INTERVAL_MS);
        return () => clearInterval(timer);
    }, [inProgress]);
    return isSlow(view, now);
}
