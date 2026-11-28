import type { Progress } from "@app/contracts";
import { segmentsOf } from "./hooks";
import styles from "./styles.module.css";

interface ProgressBarProps {
    /** null renders the striped "nothing yet" bar used while extracting. */
    progress: Progress | null;
    testId?: string;
}

export function ProgressBar({ progress, testId }: ProgressBarProps) {
    if (!progress) return <div className={styles.placeholder} data-testid={testId} aria-hidden="true" />;
    return (
        <div className={styles.bar} data-testid={testId} aria-hidden="true">
            {segmentsOf(progress).map((segment) => (
                <div
                    key={segment.key}
                    className={styles[segment.key]}
                    data-segment={segment.key}
                    style={{ width: `${segment.percent}%` }}
                />
            ))}
        </div>
    );
}
