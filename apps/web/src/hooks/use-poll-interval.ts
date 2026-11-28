import type { VersionStatus } from "@app/contracts";

export const POLL_INTERVAL_MS = 2000;

const IN_PROGRESS: readonly VersionStatus[] = ["queued", "extracting"];

export function isInProgress(status: VersionStatus): boolean {
    return IN_PROGRESS.includes(status);
}

/** refetchInterval for TanStack Query: poll every 2 s while anything visible is queued or extracting. */
export function pollWhileInProgress(statuses: readonly VersionStatus[]): number | false {
    return statuses.some(isInProgress) ? POLL_INTERVAL_MS : false;
}
