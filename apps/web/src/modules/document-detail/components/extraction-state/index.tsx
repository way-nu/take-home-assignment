"use client";

import { DOC_TYPE_LABELS, type DocumentView, type ErrorCode } from "@app/contracts";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Spinner } from "@/components/spinner";
import { formatClock } from "@/lib/format";
import { RETRY_ERROR_FALLBACK, RETRY_ERROR_TEXT, SLOW_EXTRACTION_TEXT } from "@/modules/document-detail/constants";
import { failureCopyOf, useIsSlow } from "./hooks";
import styles from "./styles.module.css";

const SKELETON_ROWS = 3;

interface ExtractionStateProps {
    view: DocumentView;
    onRetry: () => void;
    retrying: boolean;
    retryError: ErrorCode | null;
}

/** What the values column shows while a version has no values: queued, extracting, failed or superseded. */
export function ExtractionState({ view, onRetry, retrying, retryError }: ExtractionStateProps) {
    const typeLabel = DOC_TYPE_LABELS[view.type].toLowerCase();
    const slow = useIsSlow(view);

    if (view.status === "failed") {
        const canRetry = view.version === view.latest.version;
        const copy = failureCopyOf(view);
        return (
            <div className={`${styles.card} ${styles.failed}`} data-testid="document-detail-failed">
                <div className={styles.failedRow}>
                    <div className={styles.headline}>
                        <Icon name="alert" size="xl" className={styles.failedIcon} />
                        <div>
                            <div className={styles.failedTitle} data-testid="document-detail-failed-title">
                                {copy.title}
                            </div>
                            <div className={styles.body} data-testid="document-detail-failed-body">
                                {copy.body}
                            </div>
                            {view.error ? (
                                <div className={styles.meta} data-testid="document-detail-failed-error">
                                    {view.error} · attempt {view.attempts} · {formatClock(view.updatedAt)}
                                </div>
                            ) : null}
                        </div>
                    </div>
                    {canRetry ? (
                        <Button
                            variant={copy.fileProblem ? "secondary" : "primary"}
                            size="lg"
                            onClick={onRetry}
                            disabled={retrying}
                            data-testid="document-detail-retry"
                        >
                            {retrying ? "Retrying…" : "Retry extraction"}
                        </Button>
                    ) : null}
                </div>
                {retryError ? (
                    <p className={styles.retryError} role="alert">
                        {RETRY_ERROR_TEXT[retryError] ?? RETRY_ERROR_FALLBACK}
                    </p>
                ) : null}
            </div>
        );
    }

    if (view.status === "superseded") {
        return (
            <div className={styles.card} data-testid="document-detail-superseded">
                <div className={styles.title}>v{view.version} was replaced before extraction finished</div>
                <div className={styles.body}>
                    A newer upload took its place, so nothing was extracted from this version.
                </div>
            </div>
        );
    }

    const queued = view.status === "queued";
    return (
        <div className={styles.card} data-testid={queued ? "document-detail-queued" : "document-detail-extracting"}>
            <div className={styles.headline}>
                <Spinner size="xl" label={queued ? "Queued" : "Extracting"} />
                <div>
                    <div className={styles.title}>
                        {queued ? `Waiting to extract the ${typeLabel}…` : `Extracting values from the ${typeLabel}…`}
                    </div>
                    <div className={styles.body}>Usually a few seconds. You can leave this page; it keeps going.</div>
                    {slow ? (
                        <div className={styles.slow} role="status" data-testid="document-detail-slow">
                            {SLOW_EXTRACTION_TEXT}
                        </div>
                    ) : null}
                </div>
            </div>
            <div className={styles.skeleton} aria-hidden="true">
                {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                    <div key={index} className={styles.skeletonRow} />
                ))}
            </div>
        </div>
    );
}
