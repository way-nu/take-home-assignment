"use client";

import type { ErrorCode, FieldType } from "@app/contracts";
import { Alert } from "@/components/alert";
import { Button } from "@/components/button";
import { reviewErrorText } from "./hooks";

interface ReviewErrorProps {
    code: ErrorCode;
    type: FieldType;
    onOpenCurrent: () => void;
}

export function ReviewError({ code, type, onOpenCurrent }: ReviewErrorProps) {
    const text = reviewErrorText(code, type);
    const stale = code === "version_not_current";
    return (
        <Alert
            tone={stale ? "warning" : "error"}
            title={text.title}
            testId="document-detail-review-error"
            action={
                stale ? (
                    <Button variant="ghost" size="sm" onClick={onOpenCurrent} data-testid="document-detail-open-latest">
                        Open latest version
                    </Button>
                ) : null
            }
        >
            {text.body}
        </Alert>
    );
}
