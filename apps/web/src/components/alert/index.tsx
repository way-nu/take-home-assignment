import type { ReactNode } from "react";
import styles from "./styles.module.css";

interface AlertProps {
    tone: "error" | "warning";
    title: string;
    children?: ReactNode;
    action?: ReactNode;
    testId?: string;
}

export function Alert({ tone, title, children, action, testId }: AlertProps) {
    return (
        <div role="alert" className={`${styles.alert} ${styles[tone]}`} data-testid={testId}>
            <span>
                <strong className={styles.title}>{title}</strong> {children}
            </span>
            {action}
        </div>
    );
}
