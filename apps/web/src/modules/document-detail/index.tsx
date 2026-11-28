"use client";

import { DOC_TYPE_LABELS } from "@app/contracts";
import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/button";
import { ErrorState } from "@/components/error-state";
import { Icon } from "@/components/icon";
import { StatusBadge } from "@/components/status-badge";
import { UploadDialog } from "@/components/upload-dialog";
import { EvidencePanel } from "./components/evidence-panel";
import { ExtractionState } from "./components/extraction-state";
import { GapCard } from "./components/gap-card";
import { ReviewSummary } from "./components/review-summary";
import { ValueCard } from "./components/value-card";
import { ValueRow } from "./components/value-row";
import { ValueSection } from "./components/value-section";
import { VersionBanner } from "./components/version-banner";
import { VersionHistory } from "./components/version-history";
import { VersionPills } from "./components/version-pills";
import { COPY } from "./constants";
import { useDocumentDetail } from "./hooks";
import styles from "./styles.module.css";

function DocumentDetailScreen() {
    const detail = useDocumentDetail();
    const { view, document, groups } = detail;

    return (
        <>
            <AppHeader>
                <Link href="/" className={styles.back} data-testid="document-detail-back">
                    <Icon name="chevron-left" />
                    {COPY.back}
                </Link>
            </AppHeader>
            <main className={styles.page} data-testid="document-detail-page">
                {document.isPending ? (
                    <div className={styles.loading} data-testid="document-detail-loading" aria-busy="true">
                        <span className="visually-hidden">{COPY.loading}</span>
                        <div className={styles.skeletonTitle} />
                        <div className={styles.skeletonBlock} />
                    </div>
                ) : document.isError || !view ? (
                    <ErrorState
                        title={detail.notFound ? COPY.notFoundTitle : COPY.loadErrorTitle}
                        message={
                            detail.notFound
                                ? COPY.notFoundMessage
                                : detail.serviceUnavailable
                                  ? COPY.serviceUnavailableMessage
                                  : COPY.loadErrorMessage
                        }
                        onRetry={detail.notFound ? undefined : () => void document.refetch()}
                        testId="document-detail-error"
                    />
                ) : (
                    <>
                        <div className={styles.heading}>
                            <div>
                                <div className={styles.type}>{DOC_TYPE_LABELS[view.type]}</div>
                                <h1 className={styles.title} data-testid="document-detail-title">
                                    {view.title}
                                </h1>
                                <div className={styles.meta}>
                                    <VersionPills
                                        documentId={view.id}
                                        versions={detail.versions}
                                        shownVersion={view.version}
                                        currentVersion={view.currentVersion}
                                    />
                                    <StatusBadge status={view.status} testId="document-detail-status" />
                                </div>
                            </div>
                            <Button
                                size="lg"
                                onClick={() => detail.upload.setOpen(true)}
                                data-testid="document-detail-upload-version"
                            >
                                {COPY.uploadVersion}
                            </Button>
                        </div>

                        {detail.banners.length > 0 ? (
                            <div className={styles.banners}>
                                {detail.banners.map((banner) => (
                                    <VersionBanner
                                        key={banner.kind}
                                        banner={banner}
                                        documentId={view.id}
                                        shownVersion={view.version}
                                        onRetry={detail.retry.run}
                                        retrying={detail.retry.pending}
                                        onOpenNewer={detail.openNewer}
                                    />
                                ))}
                            </div>
                        ) : null}

                        {view.progress ? (
                            <div className={styles.summary}>
                                <ReviewSummary
                                    progress={view.progress}
                                    groups={groups}
                                    version={view.version}
                                    carriedFrom={detail.carriedFrom}
                                />
                            </div>
                        ) : null}

                        <div className={`${styles.panes} ${view.parsedText ? styles.twoPanes : ""}`}>
                            <div className={styles.values} aria-label="Extracted values">
                                {view.status !== "extracted" ? (
                                    <ExtractionState
                                        view={view}
                                        onRetry={detail.retry.run}
                                        retrying={detail.retry.pending}
                                        retryError={detail.retry.errorCode}
                                    />
                                ) : (
                                    <>
                                        <ValueSection
                                            title={COPY.sections.changed}
                                            count={groups.changed.length}
                                            testId="document-detail-section-changed"
                                        >
                                            {groups.changed.map((value) => (
                                                <ValueCard
                                                    key={value.id}
                                                    value={value}
                                                    detail={detail}
                                                    version={view.version}
                                                />
                                            ))}
                                        </ValueSection>
                                        <ValueSection
                                            title={COPY.sections.gaps}
                                            count={groups.gaps.length}
                                            testId="document-detail-section-gaps"
                                        >
                                            {groups.gaps.map((value) => (
                                                <GapCard key={value.id} value={value} detail={detail} />
                                            ))}
                                        </ValueSection>
                                        <ValueSection
                                            title={COPY.sections.pending}
                                            count={groups.pending.length}
                                            testId="document-detail-section-pending"
                                        >
                                            <div className={styles.group}>
                                                {groups.pending.map((value) => (
                                                    <ValueRow
                                                        key={value.id}
                                                        value={value}
                                                        detail={detail}
                                                        version={view.version}
                                                    />
                                                ))}
                                            </div>
                                        </ValueSection>
                                        <ValueSection
                                            title={
                                                detail.carriedFrom
                                                    ? `${COPY.sections.carried} v${detail.carriedFrom}`
                                                    : COPY.sections.carried.replace(" from", "")
                                            }
                                            count={groups.carried.length}
                                            testId="document-detail-section-carried"
                                            collapsible
                                        >
                                            <div className={styles.group}>
                                                {groups.carried.map((value) => (
                                                    <ValueRow
                                                        key={value.id}
                                                        value={value}
                                                        detail={detail}
                                                        version={view.version}
                                                    />
                                                ))}
                                            </div>
                                        </ValueSection>
                                        <ValueSection
                                            title={COPY.sections.reviewed}
                                            count={groups.reviewed.length}
                                            testId="document-detail-section-reviewed"
                                            collapsible
                                        >
                                            <div className={styles.group}>
                                                {groups.reviewed.map((value) => (
                                                    <ValueRow
                                                        key={value.id}
                                                        value={value}
                                                        detail={detail}
                                                        version={view.version}
                                                    />
                                                ))}
                                            </div>
                                        </ValueSection>
                                    </>
                                )}
                                <VersionHistory
                                    documentId={view.id}
                                    versions={detail.versions}
                                    shownVersion={view.version}
                                    currentVersion={view.currentVersion}
                                />
                            </div>
                            {view.parsedText ? (
                                <EvidencePanel
                                    text={view.parsedText}
                                    version={view.version}
                                    selected={detail.selected}
                                />
                            ) : null}
                        </div>
                        <UploadDialog
                            open={detail.upload.open}
                            onOpenChange={detail.upload.setOpen}
                            fixedType={view.type}
                            pending={detail.upload.pending}
                            errorCode={detail.upload.errorCode}
                            onSubmit={detail.upload.submit}
                        />
                    </>
                )}
            </main>
        </>
    );
}

export default function DocumentDetail() {
    return (
        <Suspense fallback={null}>
            <DocumentDetailScreen />
        </Suspense>
    );
}
