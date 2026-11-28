"use client";

import { Icon } from "@/components/icon";
import { useOnlineStatus } from "@/hooks/use-online-status";
import styles from "./styles.module.css";

/** Shown while the connection is down. Queries pause and resume on their own; this just says so. */
export function OfflineBanner() {
    const online = useOnlineStatus();
    if (online) return null;
    return (
        <div className={styles.banner} role="status" data-testid="offline-banner">
            <Icon name="wifi-off" size="md" />
            You&apos;re offline. We&apos;ll keep retrying and pick up where you left off when the connection is back.
        </div>
    );
}
