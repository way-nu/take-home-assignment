import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSingleFlight } from "./use-single-flight";

describe("useSingleFlight", () => {
    it("ignores a second call until the first one settles", () => {
        const { result } = renderHook(() => useSingleFlight());
        let finish = () => {};
        let starts = 0;
        const start = (done: () => void) => {
            starts += 1;
            finish = done;
        };
        expect(result.current(start)).toBe(true);
        expect(result.current(start)).toBe(false);
        expect(starts).toBe(1);
        finish();
        expect(result.current(start)).toBe(true);
        expect(starts).toBe(2);
    });
});
