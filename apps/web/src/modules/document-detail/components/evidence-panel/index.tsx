"use client";

import type { ValueView } from "@app/contracts";
import { useEvidence } from "./hooks";
import styles from "./styles.module.css";

interface EvidencePanelProps {
    text: string;
    version: number;
    selected: ValueView | null;
}

/** The version's parsed text exactly as stored, with the selected value's quote highlighted. */
export function EvidencePanel({ text, version, selected }: EvidencePanelProps) {
    const { parts, markRef, caption } = useEvidence(text, selected);
    return (
        <aside className={styles.panel} aria-label="Document text" data-testid="document-detail-evidence">
            <div className={styles.header}>
                <span className={styles.title}>Document text · v{version}</span>
                <span className={styles.caption} data-testid="document-detail-evidence-caption">
                    {caption}
                </span>
            </div>
            <pre className={styles.text}>
                {parts ? (
                    <>
                        {parts.before}
                        <mark ref={markRef} data-testid="document-detail-evidence-mark">
                            {parts.match}
                        </mark>
                        {parts.after}
                    </>
                ) : (
                    text
                )}
            </pre>
        </aside>
    );
}
