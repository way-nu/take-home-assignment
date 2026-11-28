"use client";

import type { ValueView } from "@app/contracts";
import { Badge } from "@/components/badge";
import { CorrectForm } from "@/modules/document-detail/components/correct-form";
import { ReviewError } from "@/modules/document-detail/components/review-error";
import { ValueActions } from "@/modules/document-detail/components/value-actions";
import { ValueText } from "@/modules/document-detail/components/value-text";
import { rowStateOf, type DocumentDetailState } from "@/modules/document-detail/hooks";
import { changeBadge, correctionNote, stateBadge } from "./hooks";
import styles from "./styles.module.css";

interface ValueRowProps {
    value: ValueView;
    detail: DocumentDetailState;
    version: number;
}

/** A compact row: pending values (with actions), carried-over and reviewed ones (with a quiet re-correct). */
export function ValueRow({ value, detail, version }: ValueRowProps) {
    const row = rowStateOf(value, detail);
    const badge = stateBadge(value);
    const change = changeBadge(value, version);
    const note = correctionNote(value);
    const pending = value.reviewState === "pending";

    return (
        <div
            className={`${styles.row} ${row.selected ? styles.selected : ""}`}
            data-testid="document-detail-value"
            data-field={value.field}
            data-state={value.reviewState}
            onClick={() => detail.select(value.id)}
        >
            <div className={styles.line}>
                <button
                    type="button"
                    className={styles.field}
                    onClick={() => detail.select(value.id)}
                    aria-pressed={row.selected}
                    data-testid="document-detail-select"
                >
                    {value.field}
                </button>
                <span className={styles.body}>
                    <ValueText type={value.type} value={value.effectiveValue} testId="document-detail-value-text" />
                    {note ? <span className={styles.secondary}>{note}</span> : null}
                    {pending && value.evidence ? <span className={styles.quote}>“{value.evidence}”</span> : null}
                </span>
                <span className={styles.badges}>
                    {change ? <Badge tone={change.tone}>{change.label}</Badge> : null}
                    {/* Pending rows sit under a "Pending" heading; the pill would only repeat it. */}
                    {pending ? (
                        <span className="visually-hidden" data-testid="document-detail-value-state">
                            {badge.label}
                        </span>
                    ) : (
                        <Badge tone={badge.tone} testId="document-detail-value-state">
                            {badge.label}
                        </Badge>
                    )}
                </span>
                <span className={styles.actions} onClick={(event) => event.stopPropagation()}>
                    <ValueActions value={value} detail={detail} size="sm" quiet={!pending} />
                </span>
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
        </div>
    );
}
