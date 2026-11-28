"use client";

import type { VersionSummary } from "@app/contracts";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { historyLine } from "./hooks";
import styles from "./styles.module.css";

interface VersionHistoryProps {
    documentId: string;
    versions: readonly VersionSummary[];
    shownVersion: number;
    currentVersion: number | null;
}

/** Every version, newest first, superseded ones included. Extracted ones open read-only. */
export function VersionHistory({ documentId, versions, shownVersion, currentVersion }: VersionHistoryProps) {
    if (versions.length < 2) return null;
    return (
        <section
            className={styles.section}
            aria-labelledby="version-history-title"
            data-testid="document-detail-history"
        >
            <h2 id="version-history-title" className={styles.heading}>
                Versions · {versions.length}
            </h2>
            <div className={styles.card}>
                {versions.map((version) => (
                    <div
                        key={version.version}
                        className={`${styles.row} ${version.status === "superseded" ? styles.muted : ""}`}
                        data-testid="document-detail-history-row"
                        data-version={version.version}
                        data-status={version.status}
                    >
                        <span className={styles.number}>v{version.version}</span>
                        <span className={styles.line}>{historyLine(version, currentVersion)}</span>
                        {version.status === "extracted" ? (
                            version.version === shownVersion ? (
                                <span className={styles.viewing}>Viewing</span>
                            ) : (
                                <Link
                                    href={`/documents/${encodeURIComponent(documentId)}${version.version === currentVersion ? "" : `?version=${version.version}`}`}
                                    className={styles.link}
                                    data-testid="document-detail-history-view"
                                >
                                    View
                                </Link>
                            )
                        ) : (
                            <StatusBadge status={version.status} />
                        )}
                    </div>
                ))}
            </div>
        </section>
    );
}
