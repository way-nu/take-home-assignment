"use client";

import type { VersionSummary } from "@app/contracts";
import Link from "next/link";
import styles from "./styles.module.css";

interface VersionPillsProps {
    documentId: string;
    versions: readonly VersionSummary[];
    shownVersion: number;
    currentVersion: number | null;
}

/** One pill per extracted version; the one on screen is filled, the current one says so. */
export function VersionPills({ documentId, versions, shownVersion, currentVersion }: VersionPillsProps) {
    const extracted = versions.filter((v) => v.status === "extracted" || v.version === shownVersion);
    const ordered = [...extracted].sort((a, b) => a.version - b.version);
    return (
        <>
            {ordered.map((version) => {
                const label = `v${version.version}${version.version === currentVersion ? " · current" : ""}`;
                if (version.version === shownVersion) {
                    return (
                        <span
                            key={version.version}
                            className={`${styles.pill} ${styles.active}`}
                            data-testid="document-detail-version-pill"
                            data-version={version.version}
                            aria-current="page"
                        >
                            {label}
                        </span>
                    );
                }
                const href = `/documents/${encodeURIComponent(documentId)}${version.version === currentVersion ? "" : `?version=${version.version}`}`;
                return (
                    <Link
                        key={version.version}
                        href={href}
                        className={styles.pill}
                        data-testid="document-detail-version-pill"
                        data-version={version.version}
                    >
                        {label}
                    </Link>
                );
            })}
        </>
    );
}
