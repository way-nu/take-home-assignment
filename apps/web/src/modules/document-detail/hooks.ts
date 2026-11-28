"use client";

import {
    DOC_TYPE_LABELS,
    FILE_FAILURE_CODES,
    type DocType,
    type DocumentView,
    type ReviewRequest,
    type ValueView,
} from "@app/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isInProgress, pollWhileInProgress } from "@/hooks/use-poll-interval";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { api, errorCodeOf, queryKeys } from "@/services";
import { PAGE_TITLE_SUFFIX } from "./constants";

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
    | { kind: "newer-ready"; version: number }
    | { kind: "read-only"; currentVersion: number };

/**
 * Banners only make sense on an extracted version. The "newer version" ones only on the current one: that's the
 * only version whose reviews can still carry over. `draftOpen`: a correction is being typed on this version, so a
 * newer version finishing offers "open it" instead of switching the page under the reviewer.
 */
export function bannersOf(view: DocumentView, draftOpen = false): Banner[] {
    if (view.status !== "extracted") return [];
    const banners: Banner[] = [];
    if (view.currentVersion !== null && view.version !== view.currentVersion) {
        banners.push(
            draftOpen
                ? { kind: "newer-ready", version: view.currentVersion }
                : { kind: "read-only", currentVersion: view.currentVersion },
        );
        return banners;
    }
    if (view.latest.version > view.version) {
        if (isInProgress(view.latest.status)) banners.push({ kind: "newer-running", version: view.latest.version });
        if (view.latest.status === "failed") banners.push({ kind: "newer-failed", version: view.latest.version });
    }
    return banners;
}

/** The code in a failed version's `error` ("unreadable_pdf: Invalid PDF structure." -> "unreadable_pdf"). */
export function failureCodeOf(error: string | null): string | null {
    if (!error) return null;
    const index = error.indexOf(":");
    return index > 0 ? error.slice(0, index).trim() : null;
}

/** A failure caused by the file itself: Retry gives the same result, a new version is the fix. */
export function isFileFailure(error: string | null): boolean {
    const code = failureCodeOf(error);
    return code !== null && (FILE_FAILURE_CODES as readonly string[]).includes(code);
}

export function pageTitleOf(view: DocumentView | undefined): string | null {
    return view ? `${DOC_TYPE_LABELS[view.type]} — ${view.title}${PAGE_TITLE_SUFFIX}` : null;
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
    const queryClient = useQueryClient();

    // While a correction is open the page stays on the version being edited, even after a newer one finishes.
    const [pinnedVersion, setPinnedVersion] = useState<number | null>(null);
    const document = useDocument(id, versionParam ?? pinnedVersion ?? undefined);
    const view = document.data;
    const poll = view ? pollWhileInProgress([view.status, view.latest.status]) : false;
    const versions = useVersions(id, poll);
    const review = useReview();
    const newVersion = useNewVersion(id);
    const retry = useRetry(id);

    const [selectedId, setSelectedId] = useState<string | null>(null);
    /** The open correction: a field on a version, so it can move to the same field on a newer version. */
    const [editing, setEditing] = useState<{ field: string; version: number } | null>(null);
    const [uploadOpen, setUploadOpen] = useState(false);
    /** What's typed in the open correction, kept outside the form so it survives the form remounting. */
    const draft = useRef<{ field: string; raw: string; note: string } | null>(null);
    const reviewFlight = useSingleFlight();
    const uploadFlight = useSingleFlight();

    const values = view?.values ?? [];
    const groups = groupValues(values);
    const editingValue =
        editing && view?.version === editing.version ? (values.find((v) => v.field === editing.field) ?? null) : null;
    const editingId = editingValue?.id ?? null;
    const selected =
        values.find((v) => v.id === selectedId) ??
        editingValue ??
        values.find((v) => v.id === defaultSelection(values)) ??
        null;
    const draftOpen = editingValue !== null;
    const readOnly = !view || view.version !== view.currentVersion;
    const pageTitle = pageTitleOf(view);

    useEffect(() => {
        if (pageTitle) window.document.title = pageTitle;
    }, [pageTitle]);

    const closeCorrect = () => {
        setEditing(null);
        setPinnedVersion(null);
        draft.current = null;
    };

    const submitReview = (value: ValueView, body: ReviewRequest) => {
        reviewFlight((done) =>
            review.mutate(
                { valueId: value.id, body },
                {
                    onSuccess: () => {
                        closeCorrect();
                        // Move on to the next thing to review, so approving reads top to bottom.
                        const queue = needsAttention(groups).filter((v) => v.id !== value.id);
                        if (selected?.id === value.id && queue[0]) setSelectedId(queue[0].id);
                    },
                    onSettled: done,
                },
            ),
        );
    };

    return {
        id,
        document,
        view,
        notFound: document.error ? errorCodeOf(document.error) === "document_not_found" : false,
        serviceUnavailable: document.error ? errorCodeOf(document.error) === "service_unavailable" : false,
        versions: versions.data ?? [],
        groups,
        banners: view ? bannersOf(view, draftOpen) : [],
        carriedFrom: carriedFromVersion(groups),
        selected,
        readOnly,
        select: setSelectedId,
        editingId,
        startCorrect: (valueId: string) => {
            const value = values.find((v) => v.id === valueId);
            if (!view || !value) return;
            review.reset();
            setSelectedId(valueId);
            draft.current = null;
            setEditing({ field: value.field, version: view.version });
            if (!versionParam) {
                // Seed the pinned key with what's on screen, so pinning doesn't flash a loading state.
                queryClient.setQueryData(queryKeys.documentVersion(id, view.version), view);
                setPinnedVersion(view.version);
            }
        },
        cancelCorrect: () => {
            review.reset();
            closeCorrect();
        },
        /** The draft typed so far for this field, if the form is reopening on a newer version. */
        draftFor: (field: string) => (draft.current?.field === field ? draft.current : null),
        keepDraft: (field: string, raw: string, note: string) => {
            draft.current = { field, raw, note };
        },
        /** "v3 is ready": move to it and keep the open correction (and its draft) on the same field there. */
        openNewer: async (version: number) => {
            review.reset();
            // Load the current version first, so the page never shows the old cached one without the form.
            await queryClient.fetchQuery({
                queryKey: queryKeys.documentVersion(id, undefined),
                queryFn: () => api.documents.get(id),
            });
            setSelectedId(null);
            setEditing((current) => (current ? { ...current, version } : null));
            setPinnedVersion(null);
            if (versionParam) router.push(`/documents/${encodeURIComponent(id)}`);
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
        fileFailure: view ? isFileFailure(view.error) : false,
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
                uploadFlight((done) =>
                    newVersion.mutate(file, {
                        onSuccess: () => {
                            setUploadOpen(false);
                            if (versionParam) router.push(`/documents/${encodeURIComponent(id)}`);
                        },
                        onSettled: done,
                    }),
                ),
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
