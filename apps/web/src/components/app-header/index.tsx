import type { ReactNode } from "react";
import styles from "./styles.module.css";

/** White top bar with the page's own content (brand + action, or a back link). */
export function AppHeader({ children }: { children: ReactNode }) {
    return (
        <header className={styles.header}>
            <div className={styles.inner}>{children}</div>
        </header>
    );
}
