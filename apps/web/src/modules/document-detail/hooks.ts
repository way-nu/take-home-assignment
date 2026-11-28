"use client";

import type { DocType, DocumentView, ReviewRequest, ValueView } from "@app/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { isInProgress, pollWhileInProgress } from "@/hooks/use-poll-interval";
import { api, errorCodeOf, queryKeys } from "@/services";

// ---------- pure helpers (unit tested) ----------

export interface ValueGroups {
    /** Pending values whose value or proof changed since the baseline version. */
    changed: ValueView[];
    gaps: ValueView[];
    pending: ValueView[];
    carried: ValueView[];
    reviewed: ValueView[];
}

/** Pending first (changed, then gaps, then the rest), then carried over, then reviewed on this version. */
export function groupValues(values: readonly ValueView[]): ValueGroups {
    const groups: ValueGroups = { changed: [], gaps: [], pending: [], carried: [], reviewed: [] };
    for (const value of values) {
        if (value.reviewState === "carried_over") groups.carried.push(value);
        else if (value.reviewState !== "pending") groups.reviewed.push(value);
        else if (value.changeStatus === "changed") groups.changed.push(value);
        else if (value.value === null) groups.gaps.push(value);
        else groups.pending.push(value);
    }
    return groups;
}

export function needsAttention(groups: ValueGroups): ValueView[] {
    return [...groups.changed, ...groups.gaps, ...groups.pending];
}

/** The value whose quote the panel shows first: the first one to review that has a quote. */
export function defaultSelection(values: readonly ValueView[]): string | null {
    const ordered = [...needsAttention(groupValues(values)), ...values];
    return (ordered.find((v) => v.evidenceSpan) ?? ordered[0])?.id ?? null;
}

export type Banner =
    | { kind: "newer-running"; version: number }
    | { kind: "newer-failed"; version: number }
    | { kind: "read-only"; currentVersion: number };

export function bannersOf(view: DocumentView): Banner[] {
    const banners: Banner[] = [];
    if (view.currentVersion !== null && view.version !== view.currentVersion && view.status === "extracted") {
        banners.push({ kind: "read-only", currentVersion: view.currentVersion });
    }
    if (view.latest.version > view.version) {
        if (isInProgress(view.latest.status)) banners.push({ kind: "newer-running", version: view.latest.version });
        if (view.latest.status === "failed") banners.push({ kind: "newer-failed", version: view.latest.version });
    }
    return banners;
}

/** The baseline version carried values came from, for the section title. */
export function carriedFromVersion(groups: ValueGroups): number | null {
    return groups.carried[0]?.latestReview?.carriedFromVersion ?? null;
}

// ---------- data hooks ----------

function useInvalidateDocuments() {
    const queryClient = useQueryClient();
    // ["documents"] is the prefix of every document key: list, views and version history.
    return () => queryClient.invalidateQueries({ queryKey: queryKeys.documents });
}

export function useDocument(id: string, version: number | undefined) {
    return useQuery({
        queryKey: queryKeys.documentVersion(id, version),
        queryFn: () => api.documents.get(id, version),
        refetchInterval: (query) =>
            pollWhileInProgress(query.state.data ? [query.state.data.status, query.state.data.latest.status] : []),
    });
}

export function useVersions(id: string, poll: number | false) {
    return useQuery({
        queryKey: queryKeys.versions(id),
        queryFn: () => api.documents.versions(id),
        refetchInterval: poll,
    });
}

export function useReview() {
    const invalidate = useInvalidateDocuments();
    return useMutation({
        mutationFn: ({ valueId, body }: { valueId: string; body: ReviewRequest }) => api.values.review(valueId, body),
        onSuccess: invalidate,
    });
}

export function useNewVersion(id: string) {
    const invalidate = useInvalidateDocuments();
    return useMutation({
        mutationFn: (file: File) => api.documents.uploadVersion(id, file),
        onSuccess: invalidate,
    });
}

export function useRetry(id: string) {
    const invalidate = useInvalidateDocuments();
    return useMutation({ mutationFn: () => api.documents.retry(id), onSuccess: invalidate });
}

// ---------- the screen ----------

export function useDocumentDetail() {
    const params = useParams<{ id: string }>();
    const searchParams = useSearchParams();
    const router = useRouter();
    const id = decodeURIComponent(params.id);
    const versionParam = Number(searchParams.get("version")) || undefined;

    const document = useDocument(id, versionParam);
    const view = document.data;
    const poll = view ? pollWhileInProgress([view.status, view.latest.status]) : false;
    const versions = useVersions(id, poll);
    const review = useReview();
    const newVersion = useNewVersion(id);
    const retry = useRetry(id);

    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [uploadOpen, setUploadOpen] = useState(false);

    const values = view?.values ?? [];
    const groups = groupValues(values);
    const selected =
        values.find((v) => v.id === selectedId) ?? values.find((v) => v.id === defaultSelection(values)) ?? null;
    const readOnly = !view || view.version !== view.currentVersion;

    const submitReview = (value: ValueView, body: ReviewRequest) => {
        review.mutate(
            { valueId: value.id, body },
            {
                onSuccess: () => {
                    setEditingId(null);
                    // Move on to the next thing to review, so approving reads top to bottom.
                    const queue = needsAttention(groups).filter((v) => v.id !== value.id);
                    if (selected?.id === value.id && queue[0]) setSelectedId(queue[0].id);
                },
            },
        );
    };

    return {
        id,
        document,
        view,
        notFound: document.error ? errorCodeOf(document.error) === "document_not_found" : false,
        versions: versions.data ?? [],
        groups,
        banners: view ? bannersOf(view) : [],
        carriedFrom: carriedFromVersion(groups),
        selected,
        readOnly,
        select: setSelectedId,
        editingId,
        startCorrect: (valueId: string) => {
            review.reset();
            setSelectedId(valueId);
            setEditingId(valueId);
        },
        cancelCorrect: () => {
            review.reset();
            setEditingId(null);
        },
        approve: (value: ValueView) => submitReview(value, { action: "approve" }),
        correct: (value: ValueView, raw: string, note: string) =>
            submitReview(value, { action: "correct", value: raw, ...(note.trim() ? { note: note.trim() } : {}) }),
        reviewPendingFor: review.isPending ? (review.variables?.valueId ?? null) : null,
        reviewError:
            review.error && review.variables
                ? { valueId: review.variables.valueId, code: errorCodeOf(review.error) }
                : null,
        openCurrent: () => {
            review.reset();
            router.push(`/documents/${encodeURIComponent(id)}`);
        },
        retry: {
            run: () => retry.mutate(),
            pending: retry.isPending,
            errorCode: retry.error ? errorCodeOf(retry.error) : null,
        },
        upload: {
            open: uploadOpen,
            pending: newVersion.isPending,
            errorCode: newVersion.error ? errorCodeOf(newVersion.error) : null,
            setOpen: (open: boolean) => {
                setUploadOpen(open);
                if (!open) newVersion.reset();
            },
            submit: ({ file }: { type: DocType; file: File }) =>
                newVersion.mutate(file, {
                    onSuccess: () => {
                        setUploadOpen(false);
                        if (versionParam) router.push(`/documents/${encodeURIComponent(id)}`);
                    },
                }),
        },
    };
}

export type DocumentDetailState = ReturnType<typeof useDocumentDetail>;

/** Per-row view of the screen state, so every row type reads the same flags. */
export function rowStateOf(value: ValueView, detail: DocumentDetailState) {
    return {
        selected: detail.selected?.id === value.id,
        editing: detail.editingId === value.id,
        saving: detail.reviewPendingFor === value.id,
        errorCode: detail.reviewError?.valueId === value.id ? detail.reviewError.code : null,
        readOnly: detail.readOnly,
    };
}
