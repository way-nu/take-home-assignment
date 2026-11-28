import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import styles from "./styles.module.css";

interface ErrorStateProps {
    title: string;
    message: string;
    onRetry?: () => void;
    testId?: string;
}

/** A whole-screen load failure, with a way to try again. */
export function ErrorState({ title, message, onRetry, testId }: ErrorStateProps) {
    return (
        <div className={styles.error} role="alert" data-testid={testId}>
            <Icon name="alert" size="xl" className={styles.icon} />
            <div className={styles.body}>
                <div className={styles.title}>{title}</div>
                <p className={styles.message}>{message}</p>
            </div>
            {onRetry ? (
                <Button
                    variant="primary"
                    size="lg"
                    onClick={onRetry}
                    data-testid={testId ? `${testId}-retry` : undefined}
                >
                    Try again
                </Button>
            ) : null}
        </div>
    );
}
