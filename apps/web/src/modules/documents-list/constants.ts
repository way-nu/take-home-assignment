import type { SegmentKey } from "@/components/progress-bar/hooks";

export const COPY = {
    brand: "Extract Review",
    title: "Documents",
    upload: "Upload document",
    footnote: "Sorted by what needs attention. Updates every 2 seconds while something is extracting.",
    emptyTitle: "No documents yet",
    emptyDescription:
        "Upload an invoice, lease or market report and its key values will be ready to review in a few seconds.",
    loadErrorTitle: "Couldn't load documents",
    loadErrorMessage: "Check your connection and try again.",
    serviceUnavailableMessage: "The server is having trouble reaching its database. Try again in a moment.",
    pageTitle: "Documents · Extract Review",
    loading: "Loading documents…",
    columns: { document: "Document", version: "Version", extraction: "Extraction", progress: "Review progress" },
    action: "Action",
};

export const LEGEND: readonly { key: SegmentKey; label: string }[] = [
    { key: "pending", label: "Pending" },
    { key: "gaps", label: "Gap" },
    { key: "approved", label: "Approved" },
    { key: "corrected", label: "Corrected" },
    { key: "carriedOver", label: "Carried over" },
];

export const SKELETON_ROWS = 3;
