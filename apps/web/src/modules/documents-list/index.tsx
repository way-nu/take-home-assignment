"use client";

import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Icon } from "@/components/icon";
import { UploadDialog } from "@/components/upload-dialog";
import { DocumentRow } from "./components/document-row";
import { COPY, LEGEND, SKELETON_ROWS } from "./constants";
import { useDocumentsScreen } from "./hooks";
import styles from "./styles.module.css";

export default function DocumentsList() {
    const { list, documents, summary, upload, loadErrorMessage } = useDocumentsScreen();
    const uploadButton = (
        <Button variant="primary" onClick={() => upload.setOpen(true)} data-testid="documents-list-upload">
            <Icon name="plus" />
            {COPY.upload}
        </Button>
    );

    return (
        <>
            <AppHeader>
                <div className={styles.brand}>
                    <span className={styles.logo}>
                        <Icon name="document-check" />
                    </span>
                    {COPY.brand}
                </div>
                {uploadButton}
            </AppHeader>
            <main className={styles.page} data-testid="documents-list-page">
                <div className={styles.heading}>
                    <div>
                        <h1 className={styles.title}>{COPY.title}</h1>
                        <p className={styles.summary} data-testid="documents-list-summary">
                            {summary ?? " "}
                        </p>
                    </div>
                    <ul className={styles.legend} aria-label="Legend">
                        {LEGEND.map((item) => (
                            <li key={item.key} className={styles.legendItem}>
                                <span className={`${styles.dot} ${styles[item.key]}`} aria-hidden="true" />
                                {item.label}
                            </li>
                        ))}
                    </ul>
                </div>

                {list.isPending ? (
                    <div className={styles.card} data-testid="documents-list-loading" aria-busy="true">
                        <span className="visually-hidden">{COPY.loading}</span>
                        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                            <div key={index} className={styles.skeletonRow} />
                        ))}
                    </div>
                ) : list.isError ? (
                    <ErrorState
                        title={COPY.loadErrorTitle}
                        message={loadErrorMessage}
                        onRetry={() => void list.refetch()}
                        testId="documents-list-error"
                    />
                ) : documents.length === 0 ? (
                    <EmptyState
                        title={COPY.emptyTitle}
                        description={COPY.emptyDescription}
                        action={uploadButton}
                        testId="documents-list-empty"
                    />
                ) : (
                    <>
                        <div className={styles.card}>
                            <table className={styles.table} data-testid="documents-list-table">
                                <thead>
                                    <tr>
                                        <th className={styles.firstHeader}>{COPY.columns.document}</th>
                                        <th>{COPY.columns.version}</th>
                                        <th>{COPY.columns.extraction}</th>
                                        <th className={styles.progressHeader}>{COPY.columns.progress}</th>
                                        <th>
                                            <span className="visually-hidden">{COPY.action}</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {documents.map((document) => (
                                        <DocumentRow key={document.id} document={document} />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <p className={styles.footnote}>{COPY.footnote}</p>
                    </>
                )}
            </main>
            <UploadDialog
                open={upload.open}
                onOpenChange={upload.setOpen}
                pending={upload.pending}
                errorCode={upload.errorCode}
                onSubmit={upload.submit}
            />
        </>
    );
}
