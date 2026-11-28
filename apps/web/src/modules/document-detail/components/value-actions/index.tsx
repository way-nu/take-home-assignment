"use client";

import type { ValueView } from "@app/contracts";
import { Button } from "@/components/button";
import { COPY } from "@/modules/document-detail/constants";
import { rowStateOf, type DocumentDetailState } from "@/modules/document-detail/hooks";
import styles from "./styles.module.css";

interface ValueActionsProps {
    value: ValueView;
    detail: DocumentDetailState;
    size?: "sm" | "md";
    /** Already-reviewed rows only offer a re-correction, as a quiet link-style button. */
    quiet?: boolean;
}

/** Approve / Correct, or for a gap: Add value / Confirm not in document. Hidden on read-only versions. */
export function ValueActions({ value, detail, size = "md", quiet = false }: ValueActionsProps) {
    const row = rowStateOf(value, detail);
    if (row.readOnly || row.editing) return null;
    const isGap = value.value === null && value.effectiveValue === null;

    if (quiet) {
        return (
            <Button
                variant="ghost"
                size="sm"
                disabled={row.saving}
                onClick={() => detail.startCorrect(value.id)}
                data-testid="document-detail-correct"
            >
                {COPY.correct}
            </Button>
        );
    }

    return (
        <div className={styles.actions}>
            <Button
                size={size}
                disabled={row.saving}
                onClick={() => detail.startCorrect(value.id)}
                data-testid={isGap ? "document-detail-add-value" : "document-detail-correct"}
            >
                {isGap ? COPY.addValue : COPY.correct}
            </Button>
            <Button
                variant="primary"
                size={size}
                disabled={row.saving}
                onClick={() => detail.approve(value)}
                data-testid={isGap ? "document-detail-confirm-gap" : "document-detail-approve"}
            >
                {row.saving ? COPY.saving : isGap ? COPY.confirmGap : COPY.approve}
            </Button>
        </div>
    );
}
