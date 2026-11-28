"use client";

import type { DocType, DocumentListItem } from "@app/contracts";
import { DOC_TYPE_LABELS } from "@app/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { isInProgress, pollWhileInProgress } from "@/hooks/use-poll-interval";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { formatTimeAgo, plural } from "@/lib/format";
import { api, errorCodeOf, queryKeys } from "@/services";
import { COPY } from "./constants";

export type Attention = "failed" | "review" | "in_progress" | "done";

const ATTENTION_RANK: Record<Attention, number> = { failed: 0, review: 1, in_progress: 2, done: 3 };

/** Values a reviewer still has to look at on the current version: unreviewed values plus unreviewed gaps. */
export function needsReviewCount(document: DocumentListItem): number {
    return document.progress ? document.progress.pending + document.progress.gaps : 0;
}

export function attentionOf(document: DocumentListItem): Attention {
    if (document.latest.status === "failed") return "failed";
    if (needsReviewCount(document) > 0) return "review";
    if (isInProgress(document.latest.status)) return "in_progress";
    return "done";
}

/** Failed first, then anything to review, then running, then done; most recent activity first within each. */
export function sortByAttention(documents: readonly DocumentListItem[]): DocumentListItem[] {
    return [...documents].sort(
        (a, b) =>
            ATTENTION_RANK[attentionOf(a)] - ATTENTION_RANK[attentionOf(b)] ||
            b.latest.updatedAt.localeCompare(a.latest.updatedAt),
    );
}

export function summarize(documents: readonly DocumentListItem[]): string {
    const needReview = documents.filter((d) => needsReviewCount(d) > 0).length;
    const queued = documents.filter((d) => d.latest.status === "queued").length;
    const extracting = documents.filter((d) => d.latest.status === "extracting").length;
    const failed = documents.filter((d) => d.latest.status === "failed").length;
    const parts = [plural(documents.length, "document")];
    if (needReview) parts.push(`${needReview} need${needReview === 1 ? "s" : ""} review`);
    if (extracting) parts.push(`${extracting} extracting`);
    if (queued) parts.push(`${queued} queued`);
    if (failed) parts.push(`${failed} failed`);
    return parts.join(" · ");
}

/** "Invoice · v2 extracted 2 min ago" */
export function subtitleOf(document: DocumentListItem, now: number = Date.now()): string {
    const { latest } = document;
    const prefix = latest.version > 1 ? `v${latest.version} ` : "";
    let detail: string;
    if (latest.status === "failed") detail = `${prefix}failed ${formatTimeAgo(latest.updatedAt, now)}`;
    else if (latest.status === "extracted" && latest.extractedAt)
        detail = `${prefix}extracted ${formatTimeAgo(latest.extractedAt, now)}`;
    else detail = `${prefix}uploaded ${formatTimeAgo(latest.createdAt, now)}`;
    return `${DOC_TYPE_LABELS[document.type]} · ${detail}`;
}

export function useDocumentsList() {
    return useQuery({
        queryKey: queryKeys.documents,
        queryFn: () => api.documents.list(),
        refetchInterval: (query) => pollWhileInProgress(query.state.data?.map((d) => d.latest.status) ?? []),
    });
}

export function useUploadDocument() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: { type: DocType; file: File }) => api.documents.upload(input),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.documents }),
    });
}

export function useDocumentsScreen() {
    const list = useDocumentsList();
    const upload = useUploadDocument();
    const [uploadOpen, setUploadOpen] = useState(false);
    const singleFlight = useSingleFlight();
    const documents = list.data ? sortByAttention(list.data) : [];

    useEffect(() => {
        window.document.title = COPY.pageTitle;
    }, []);

    return {
        list,
        documents,
        summary: list.data ? summarize(list.data) : null,
        loadErrorMessage:
            list.error && errorCodeOf(list.error) === "service_unavailable"
                ? COPY.serviceUnavailableMessage
                : COPY.loadErrorMessage,
        upload: {
            open: uploadOpen,
            pending: upload.isPending,
            errorCode: upload.error ? errorCodeOf(upload.error) : null,
            setOpen: (open: boolean) => {
                setUploadOpen(open);
                if (!open) upload.reset();
            },
            submit: (input: { type: DocType; file: File }) =>
                singleFlight((done) =>
                    upload.mutate(input, { onSuccess: () => setUploadOpen(false), onSettled: done }),
                ),
        },
    };
}
