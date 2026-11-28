import type { ValueView } from "@app/contracts";
import { formatValueInline } from "@/lib/format";

export type PreviousReviewTone = "approved" | "corrected" | "none";

/** "Approved on v1", "Corrected on v1 to …", "Not reviewed on v1", "Gap on v1". */
export function previousReviewText(value: ValueView): { text: string; tone: PreviousReviewTone } | null {
    const previous = value.previous;
    if (!previous) return null;
    const review = previous.review;
    if (!review) return { text: `Not reviewed on v${previous.version}`, tone: "none" };
    if (review.action === "approve") {
        return {
            text:
                previous.value === null
                    ? `Confirmed missing on v${previous.version}`
                    : `Approved on v${previous.version}`,
            tone: "approved",
        };
    }
    return {
        text: `Corrected on v${previous.version} to ${formatValueInline(value.type, review.correctedValue)}`,
        tone: "corrected",
    };
}
