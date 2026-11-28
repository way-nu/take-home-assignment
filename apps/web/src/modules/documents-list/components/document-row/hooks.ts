import type { DocumentListItem } from "@app/contracts";
import { isInProgress } from "@/hooks/use-poll-interval";
import { plural } from "@/lib/format";
import { needsReviewCount, subtitleOf } from "@/modules/documents-list/hooks";

export type ProgressPart = { text: string; tone: "pending" | "gap" | "done" | "plain" | "failed" };

/** The line under the progress bar, as styled parts: "2 pending · 3 carried over". */
export function progressParts(document: DocumentListItem): ProgressPart[] {
    const { progress, latest } = document;
    const parts: ProgressPart[] = [];
    if (!progress) {
        if (latest.status === "failed") return [{ text: "Extraction failed", tone: "failed" }];
        return [{ text: "Values appear when extraction finishes", tone: "plain" }];
    }
    if (progress.pending) parts.push({ text: `${progress.pending} pending`, tone: "pending" });
    if (progress.gaps) parts.push({ text: plural(progress.gaps, "gap"), tone: "gap" });
    if (progress.approved) parts.push({ text: `${progress.approved} approved`, tone: "plain" });
    if (progress.corrected) parts.push({ text: `${progress.corrected} corrected`, tone: "plain" });
    if (progress.carriedOver) parts.push({ text: `${progress.carriedOver} carried over`, tone: "plain" });
    if (!progress.pending && !progress.gaps) parts.unshift({ text: `All ${progress.total} reviewed`, tone: "done" });
    if (latest.version > progress.version) {
        if (isInProgress(latest.status)) parts.push({ text: `v${latest.version} extracting`, tone: "plain" });
        if (latest.status === "failed") parts.push({ text: `v${latest.version} failed`, tone: "failed" });
    }
    return parts;
}

export function statusVersionOf(document: DocumentListItem): number | null {
    const shown = document.currentVersion ?? document.latest.version;
    return document.latest.version !== shown ? document.latest.version : null;
}

export function useDocumentRow(document: DocumentListItem) {
    const toReview = needsReviewCount(document);
    return {
        href: `/documents/${encodeURIComponent(document.id)}`,
        subtitle: subtitleOf(document),
        versionLabel: `v${document.currentVersion ?? document.latest.version}`,
        /** Set when the status belongs to a newer version than the one shown ("v2 · Failed" beside v1). */
        statusVersion: statusVersionOf(document),
        toReview,
        actionLabel: toReview > 0 ? `Review ${toReview}` : "Open",
        progressParts: progressParts(document),
    };
}
