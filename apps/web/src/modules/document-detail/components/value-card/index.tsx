"use client";

import type { ValueView } from "@app/contracts";
import { Badge } from "@/components/badge";
import { Icon } from "@/components/icon";
import { CorrectForm } from "@/modules/document-detail/components/correct-form";
import { ReviewError } from "@/modules/document-detail/components/review-error";
import { ValueActions } from "@/modules/document-detail/components/value-actions";
import { changeBadge, stateBadge } from "@/modules/document-detail/components/value-row/hooks";
import { ValueText } from "@/modules/document-detail/components/value-text";
import { rowStateOf, type DocumentDetailState } from "@/modules/document-detail/hooks";
import { previousReviewText } from "./hooks";
import styles from "./styles.module.css";

interface ValueCardProps {
    value: ValueView;
    detail: DocumentDetailState;
    version: number;
}

/** A changed value: the new value and its quote beside the previous version's value and review. */
export function ValueCard({ value, detail, version }: ValueCardProps) {
    const row = rowStateOf(value, detail);
    const badge = stateBadge(value);
    const change = changeBadge(value, version);
    const previousReview = previousReviewText(value);

    return (
        <article
            className={`${styles.card} ${row.selected ? styles.selected : ""}`}
            data-testid="document-detail-value"
            data-field={value.field}
            data-state={value.reviewState}
            data-change={value.changeStatus}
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
                    <Badge tone={badge.tone} testId="document-detail-value-state">
                        {badge.label}
                    </Badge>
                    {change ? <Badge tone={change.tone}>{change.label}</Badge> : null}
                </div>
                <span onClick={(event) => event.stopPropagation()}>
                    <ValueActions value={value} detail={detail} />
                </span>
            </div>
            <div className={styles.compare}>
                <div>
                    <div className={styles.caption}>v{version} value</div>
                    <div className={styles.value}>
                        <ValueText
                            type={value.type}
                            value={value.effectiveValue}
                            size="lg"
                            testId="document-detail-value-text"
                        />
                    </div>
                    {value.evidence ? (
                        <div className={`${styles.quote} ${row.selected ? styles.quoteSelected : ""}`}>
                            “{value.evidence}”
                            {row.selected ? <span className={styles.quoteNote}> · highlighted</span> : null}
                        </div>
                    ) : null}
                </div>
                {value.previous ? (
                    <div className={styles.previous} data-testid="document-detail-previous">
                        <div className={styles.caption}>v{value.previous.version} value</div>
                        <div className={styles.value}>
                            <ValueText type={value.type} value={value.previous.value} size="lg" struck />
                        </div>
                        {previousReview ? (
                            <div className={`${styles.previousReview} ${styles[previousReview.tone]}`}>
                                {previousReview.tone === "approved" ? <Icon name="check" size="sm" /> : null}
                                {previousReview.text}
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </div>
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
