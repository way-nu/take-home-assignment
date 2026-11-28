"use client";

import type { DocumentListItem } from "@app/contracts";
import Link from "next/link";
import { ButtonLink } from "@/components/button";
import { ProgressBar } from "@/components/progress-bar";
import { StatusBadge } from "@/components/status-badge";
import { useDocumentRow } from "./hooks";
import styles from "./styles.module.css";

export function DocumentRow({ document }: { document: DocumentListItem }) {
    const row = useDocumentRow(document);
    return (
        <tr className={styles.row} data-testid="documents-list-row" data-doc-id={document.id}>
            <td className={styles.documentCell}>
                <Link href={row.href} className={styles.title} data-testid="documents-list-row-title">
                    {document.title}
                </Link>
                <div className={styles.subtitle}>{row.subtitle}</div>
            </td>
            <td className={styles.cell}>
                <span className={styles.version}>{row.versionLabel}</span>
            </td>
            <td className={styles.cell}>
                <StatusBadge
                    status={document.latest.status}
                    version={row.statusVersion}
                    testId="documents-list-row-status"
                />
            </td>
            <td className={styles.cell} data-testid="documents-list-row-progress">
                <ProgressBar progress={document.progress} />
                <div className={styles.progressText}>
                    {row.progressParts.map((part, index) => (
                        <span key={part.text}>
                            {index > 0 ? " · " : null}
                            <span className={`${styles.part} ${styles[part.tone]}`}>{part.text}</span>
                        </span>
                    ))}
                </div>
            </td>
            <td className={styles.actionCell}>
                <ButtonLink
                    href={row.href}
                    size="sm"
                    variant={row.toReview > 0 ? "attention" : "secondary"}
                    data-testid="documents-list-row-action"
                    aria-label={`${row.actionLabel}: ${document.title}`}
                >
                    {row.actionLabel}
                </ButtonLink>
            </td>
        </tr>
    );
}
