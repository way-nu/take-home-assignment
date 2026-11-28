import type { FieldType, FieldValue } from "@app/contracts";
import { formatValue } from "@/lib/format";
import styles from "./styles.module.css";

interface ValueTextProps {
    type: FieldType;
    value: FieldValue | null;
    size?: "md" | "lg";
    /** The superseded value of a changed row. */
    struck?: boolean;
    testId?: string;
}

export function ValueText({ type, value, size = "md", struck = false, testId }: ValueTextProps) {
    const formatted = formatValue(type, value);
    return (
        <span className={`${styles.value} ${styles[size]} ${struck ? styles.struck : ""}`} data-testid={testId}>
            {formatted ? formatted.text : <span className={styles.empty}>No value</span>}
            {formatted?.unit ? <span className={styles.unit}> {formatted.unit}</span> : null}
        </span>
    );
}
