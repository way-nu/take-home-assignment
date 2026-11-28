import type { ReactNode } from "react";
import styles from "./styles.module.css";

export type BadgeTone =
    | "pending"
    | "gap"
    | "approved"
    | "corrected"
    | "carried"
    | "extracting"
    | "failed"
    | "neutral"
    | "changed"
    | "outline";

interface BadgeProps {
    tone: BadgeTone;
    children: ReactNode;
    size?: "sm" | "md";
    testId?: string;
}

/** A coloured pill that always carries a text label (status is never colour only). */
export function Badge({ tone, children, size = "sm", testId }: BadgeProps) {
    return (
        <span className={`${styles.badge} ${styles[tone]} ${styles[size]}`} data-testid={testId} data-tone={tone}>
            {children}
        </span>
    );
}
