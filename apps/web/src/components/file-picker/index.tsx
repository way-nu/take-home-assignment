"use client";

import { formatBytes } from "@/lib/format";
import styles from "./styles.module.css";

interface FilePickerProps {
    id: string;
    file: File | null;
    onChange: (file: File | null) => void;
    testId: string;
}

/** A styled native file input: the whole box is the label, so click and keyboard both open the picker. */
export function FilePicker({ id, file, onChange, testId }: FilePickerProps) {
    return (
        <label htmlFor={id} className={styles.picker} data-testid={`${testId}-picker`}>
            <span className={styles.tile} aria-hidden="true">
                PDF
            </span>
            <span className={styles.body}>
                {file ? (
                    <>
                        <span className={styles.name} data-testid={`${testId}-file-name`}>
                            {file.name}
                        </span>
                        <span className={styles.meta}>{formatBytes(file.size)} · ready to upload</span>
                    </>
                ) : (
                    <>
                        <span className={styles.prompt}>Choose a PDF</span>
                        <span className={styles.meta}>Click to browse your files</span>
                    </>
                )}
            </span>
            <span className={styles.change}>{file ? "Change" : "Browse"}</span>
            <input
                id={id}
                type="file"
                accept="application/pdf,.pdf"
                className="visually-hidden"
                data-testid={`${testId}-file`}
                onChange={(event) => onChange(event.target.files?.[0] ?? null)}
            />
        </label>
    );
}
