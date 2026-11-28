import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import styles from "./styles.module.css";

interface EmptyStateProps {
    title: string;
    description: string;
    action?: ReactNode;
    testId?: string;
}

export function EmptyState({ title, description, action, testId }: EmptyStateProps) {
    return (
        <div className={styles.empty} data-testid={testId}>
            <div className={styles.icon}>
                <Icon name="document" size="2xl" />
            </div>
            <div className={styles.title}>{title}</div>
            <p className={styles.description}>{description}</p>
            {action}
        </div>
    );
}
