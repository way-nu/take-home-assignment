import type { Progress } from "@app/contracts";
import type { BadgeTone } from "@/components/badge";
import { plural } from "@/lib/format";
import type { ValueGroups } from "@/modules/document-detail/hooks";

export interface Chip {
    tone: BadgeTone;
    label: string;
}

export function chipsOf(progress: Progress): Chip[] {
    const chips: Chip[] = [];
    if (progress.pending) chips.push({ tone: "pending", label: `${progress.pending} pending` });
    if (progress.gaps) chips.push({ tone: "gap", label: plural(progress.gaps, "gap") });
    if (progress.approved) chips.push({ tone: "approved", label: `${progress.approved} approved` });
    if (progress.corrected) chips.push({ tone: "corrected", label: `${progress.corrected} corrected` });
    if (progress.carriedOver) chips.push({ tone: "carried", label: `${progress.carriedOver} carried over` });
    if (!progress.pending && !progress.gaps)
        chips.unshift({ tone: "approved", label: `All ${progress.total} reviewed` });
    return chips;
}

/** After a re-extraction: "2 values changed in v2 and need review." / "3 carried over from v1 with their reviews". */
export function changeSummary(groups: ValueGroups, version: number, carriedFrom: number | null, progress: Progress) {
    if (groups.changed.length === 0) return null;
    const changed = `${plural(groups.changed.length, "value")} changed in v${version} and need${groups.changed.length === 1 ? "s" : ""} review.`;
    const carried = carriedFrom
        ? `${progress.carriedOver} carried over from v${carriedFrom} with their reviews`
        : `${progress.carriedOver} carried over`;
    return { headline: changed, detail: `${carried} · ${plural(progress.gaps, "gap")}` };
}
