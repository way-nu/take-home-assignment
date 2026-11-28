"use client";

import type { ValueView } from "@app/contracts";
import { Badge } from "@/components/badge";
import { CorrectForm } from "@/modules/document-detail/components/correct-form";
import { ReviewError } from "@/modules/document-detail/components/review-error";
import { ValueActions } from "@/modules/document-detail/components/value-actions";
import { COPY, GAP_TITLES } from "@/modules/document-detail/constants";
import { rowStateOf, type DocumentDetailState } from "@/modules/document-detail/hooks";
import styles from "./styles.module.css";

/** A field we couldn't back with a quote. Always shown with its reason, never collapsed. */
export function GapCard({ value, detail }: { value: ValueView; detail: DocumentDetailState }) {
    const row = rowStateOf(value, detail);
    return (
        <article
            className={`${styles.card} ${row.selected ? styles.selected : ""}`}
            data-testid="document-detail-value"
            data-field={value.field}
            data-state="gap"
            onClick={() => detail.select(value.id)}
        >
            <div className={styles.header}>
                <div className={styles.labels}>
                    <button
                        type="button"
                        className={styles.field}
                        onClick={() => detail.select(value.id)}
                        aria-pressed={row.selected}
                        data-testid="document-detail-select"
                    >
                        {value.field}
                    </button>
                    <Badge tone="gap" testId="document-detail-value-state">
                        Gap
                    </Badge>
                </div>
                <span onClick={(event) => event.stopPropagation()}>
                    <ValueActions value={value} detail={detail} />
                </span>
            </div>
            <div className={styles.noValue}>{COPY.noValue}</div>
            {value.gap ? (
                <p className={styles.reason} data-testid="document-detail-gap-reason">
                    <strong>{GAP_TITLES[value.gap.code]}</strong> {value.gap.reason}
                </p>
            ) : null}
            {row.errorCode ? (
                <div className={styles.error}>
                    <ReviewError code={row.errorCode} type={value.type} onOpenCurrent={detail.openCurrent} />
                </div>
            ) : null}
            {row.editing ? (
                <div onClick={(event) => event.stopPropagation()}>
                    <CorrectForm value={value} detail={detail} />
                </div>
            ) : null}
        </article>
    );
}
