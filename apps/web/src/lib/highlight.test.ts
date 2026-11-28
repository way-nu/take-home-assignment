import { describe, expect, it } from "vitest";
import { splitAtSpan } from "./highlight";

const TEXT = "Subtotal: $5,640.00\nTotal Due: $6,126.45\nThanks";

describe("splitAtSpan", () => {
    it("splits the raw text around the span", () => {
        const start = TEXT.indexOf("Total Due");
        const parts = splitAtSpan(TEXT, [start, start + "Total Due: $6,126.45".length]);
        expect(parts).toEqual({
            before: "Subtotal: $5,640.00\n",
            match: "Total Due: $6,126.45",
            after: "\nThanks",
        });
    });

    it("keeps line breaks inside the match (offsets are into the raw text)", () => {
        const text = "twenty-four (24)\nmonths, commencing";
        expect(splitAtSpan(text, [0, 23])?.match).toBe("twenty-four (24)\nmonths");
    });

    it("returns null for a missing or out-of-range span", () => {
        expect(splitAtSpan(TEXT, null)).toBeNull();
        expect(splitAtSpan(TEXT, [10, 5])).toBeNull();
        expect(splitAtSpan(TEXT, [0, TEXT.length + 1])).toBeNull();
    });
});
