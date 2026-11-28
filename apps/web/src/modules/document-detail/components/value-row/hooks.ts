import type { ValueView } from "@app/contracts";
import type { BadgeTone } from "@/components/badge";
import { formatValueInline } from "@/lib/format";

export interface BadgeSpec {
    tone: BadgeTone;
    label: string;
}

/** The review-state pill. Carried rows say what was carried ("Carried over · Corrected"). */
export function stateBadge(value: ValueView): BadgeSpec {
    const action = value.latestReview?.action;
    const isGap = value.value === null;
    switch (value.reviewState) {
        case "pending":
            return isGap ? { tone: "gap", label: "Gap" } : { tone: "pending", label: "Pending" };
        case "approved":
            return { tone: "approved", label: isGap ? "Confirmed not in document" : "Approved" };
        case "corrected":
            return { tone: "corrected", label: "Corrected" };
        case "carried_over":
            return { tone: "carried", label: `Carried over · ${action === "correct" ? "Corrected" : "Approved"}` };
    }
}

/** How the value relates to the previous version, for pending rows on v2+. */
export function changeBadge(value: ValueView, version: number): BadgeSpec | null {
    if (value.reviewState !== "pending" || version <= 1) return null;
    if (value.changeStatus === "changed") return { tone: "changed", label: `Changed in v${version}` };
    if (value.changeStatus === "new") return { tone: "outline", label: `New in v${version}` };
    return { tone: "outline", label: "Unchanged" };
}

/** For a corrected value: what the model said, plus the reviewer's note. */
export function correctionNote(value: ValueView): string | null {
    if (value.latestReview?.action !== "correct") return null;
    const extracted = value.value === null ? "a gap" : `“${formatValueInline(value.type, value.value)}”`;
    const note = value.latestReview.note ? ` · note: ${value.latestReview.note}` : "";
    return `Extracted as ${extracted}${note}`;
}
