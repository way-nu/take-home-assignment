"use client";

import Link from "next/link";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Spinner } from "@/components/spinner";
import type { Banner } from "@/modules/document-detail/hooks";
import styles from "./styles.module.css";

interface VersionBannerProps {
    banner: Banner;
    documentId: string;
    shownVersion: number;
    onRetry: () => void;
    retrying: boolean;
    onOpenNewer: (version: number) => void;
}

export function VersionBanner({
    banner,
    documentId,
    shownVersion,
    onRetry,
    retrying,
    onOpenNewer,
}: VersionBannerProps) {
    if (banner.kind === "newer-ready") {
        return (
            <div
                className={`${styles.banner} ${styles.running}`}
                role="status"
                data-testid="document-detail-banner-ready"
            >
                <Icon name="check" size="xl" />
                <div className={styles.grow}>
                    <div className={styles.title}>v{banner.version} is ready</div>
                    <div className={styles.body}>
                        Your correction isn&apos;t saved yet. Open v{banner.version} to finish it there; what you typed
                        comes with you.
                    </div>
                </div>
                <Button
                    variant="primary"
                    onClick={() => onOpenNewer(banner.version)}
                    data-testid="document-detail-open-newer"
                >
                    Open v{banner.version}
                </Button>
            </div>
        );
    }
    if (banner.kind === "newer-running") {
        return (
            <div
                className={`${styles.banner} ${styles.running}`}
                role="status"
                data-testid="document-detail-banner-newer"
            >
                <Spinner size="xl" />
                <div>
                    <div className={styles.title}>v{banner.version} is extracting</div>
                    <div className={styles.body}>
                        You&apos;re still reviewing v{shownVersion}. Reviews you make now carry over to v
                        {banner.version} wherever the evidence didn&apos;t change.
                    </div>
                </div>
            </div>
        );
    }
    if (banner.kind === "newer-failed") {
        return (
            <div
                className={`${styles.banner} ${styles.failed}`}
                role="alert"
                data-testid="document-detail-banner-failed"
            >
                <Icon name="alert" size="xl" />
                <div className={styles.grow}>
                    <div className={styles.title}>v{banner.version} failed to extract</div>
                    <div className={styles.body}>
                        You&apos;re reviewing v{shownVersion}. Retry to extract the new version.
                    </div>
                </div>
                <Button variant="primary" onClick={onRetry} disabled={retrying} data-testid="document-detail-retry">
                    Retry extraction
                </Button>
            </div>
        );
    }
    return (
        <div className={`${styles.banner} ${styles.readOnly}`} data-testid="document-detail-banner-readonly">
            <Icon name="clock" size="xl" />
            <div className={styles.grow}>
                <div className={styles.title}>You&apos;re viewing v{shownVersion}, an older version</div>
                <div className={styles.body}>It&apos;s read-only. Reviews happen on the current version.</div>
            </div>
            <Link href={`/documents/${encodeURIComponent(documentId)}`} data-testid="document-detail-open-current">
                Open v{banner.currentVersion}
            </Link>
        </div>
    );
}
