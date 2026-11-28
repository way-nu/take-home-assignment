import type { VersionStatus } from "@app/contracts";
import type { BadgeTone } from "@/components/badge";

export const VERSION_STATUS_LABELS: Record<VersionStatus, string> = {
    queued: "Queued",
    extracting: "Extracting",
    extracted: "Extracted",
    failed: "Failed",
    superseded: "Superseded",
};

export const VERSION_STATUS_TONES: Record<VersionStatus, BadgeTone> = {
    queued: "neutral",
    extracting: "extracting",
    extracted: "neutral",
    failed: "failed",
    superseded: "outline",
};
