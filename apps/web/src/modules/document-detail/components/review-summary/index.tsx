import type { Progress } from "@app/contracts";
import { Badge } from "@/components/badge";
import type { ValueGroups } from "@/modules/document-detail/hooks";
import { changeSummary, chipsOf } from "./hooks";
import styles from "./styles.module.css";

interface ReviewSummaryProps {
    progress: Progress;
    groups: ValueGroups;
    version: number;
    carriedFrom: number | null;
}

export function ReviewSummary({ progress, groups, version, carriedFrom }: ReviewSummaryProps) {
    const changes = changeSummary(groups, version, carriedFrom, progress);
    if (changes) {
        return (
            <div className={styles.banner} data-testid="document-detail-summary">
                <strong className={styles.headline}>{changes.headline}</strong>
                <span className={styles.detail}>{changes.detail}</span>
            </div>
        );
    }
    return (
        <div className={styles.chips} data-testid="document-detail-summary">
            {chipsOf(progress).map((chip) => (
                <Badge key={chip.label} tone={chip.tone} size="md">
                    {chip.label}
                </Badge>
            ))}
        </div>
    );
}
