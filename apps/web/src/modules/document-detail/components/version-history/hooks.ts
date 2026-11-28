import type { VersionSummary } from "@app/contracts";
import { formatClock } from "@/lib/format";

/** "Extracted 10:31 · 2 reviewed, 3 carried over", "Uploaded 10:50 · replaced before extraction finished". */
export function historyLine(version: VersionSummary, currentVersion: number | null): string {
    switch (version.status) {
        case "queued":
        case "extracting":
            return `Uploaded ${formatClock(version.createdAt)}`;
        case "superseded":
            return `Uploaded ${formatClock(version.createdAt)} · replaced before extraction finished`;
        case "failed":
            return `Failed ${formatClock(version.updatedAt)} after ${version.attempts} attempt${version.attempts === 1 ? "" : "s"}`;
        case "extracted": {
            const progress = version.progress;
            const parts: string[] = [];
            if (progress) {
                const reviewed = progress.approved + progress.corrected;
                const open = progress.pending + progress.gaps;
                if (reviewed) parts.push(`${reviewed} reviewed`);
                if (progress.carriedOver) parts.push(`${progress.carriedOver} carried over`);
                if (open) parts.push(`${open} to review`);
            }
            const readOnly = version.version !== currentVersion ? " · read-only" : "";
            return `Extracted ${version.extractedAt ? formatClock(version.extractedAt) : ""}${parts.length ? ` · ${parts.join(", ")}` : ""}${readOnly}`;
        }
    }
}
