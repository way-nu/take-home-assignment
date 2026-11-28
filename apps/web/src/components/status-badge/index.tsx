import type { VersionStatus } from "@app/contracts";
import { Badge } from "@/components/badge";
import { Icon } from "@/components/icon";
import { Spinner } from "@/components/spinner";
import { VERSION_STATUS_LABELS, VERSION_STATUS_TONES } from "./constants";

interface StatusBadgeProps {
    status: VersionStatus;
    testId?: string;
}

/** Extraction status of a version: icon + label, spinner while it's running. */
export function StatusBadge({ status, testId }: StatusBadgeProps) {
    return (
        <Badge tone={VERSION_STATUS_TONES[status]} size="md" testId={testId}>
            {status === "extracting" ? <Spinner /> : null}
            {status === "extracted" ? <Icon name="check" size="sm" /> : null}
            {status === "queued" ? <Icon name="clock" size="sm" /> : null}
            {status === "failed" ? <Icon name="alert" size="sm" /> : null}
            {VERSION_STATUS_LABELS[status]}
        </Badge>
    );
}
