import type { Progress } from "@app/contracts";

export type SegmentKey = "pending" | "gaps" | "approved" | "corrected" | "carriedOver";

export interface Segment {
    key: SegmentKey;
    count: number;
    percent: number;
}

const ORDER: readonly SegmentKey[] = ["pending", "gaps", "approved", "corrected", "carriedOver"];

/** Non-empty buckets in display order, as widths that add up to 100. */
export function segmentsOf(progress: Progress): Segment[] {
    if (progress.total === 0) return [];
    return ORDER.filter((key) => progress[key] > 0).map((key) => ({
        key,
        count: progress[key],
        percent: (progress[key] / progress.total) * 100,
    }));
}
