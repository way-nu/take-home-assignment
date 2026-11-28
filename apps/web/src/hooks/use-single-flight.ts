"use client";

import { useRef } from "react";

/**
 * Lets one async action run at a time. A second call while the first is in flight is ignored: a double click or a
 * second Enter lands before React re-renders the disabled button, so `isPending` alone can't stop it.
 *
 * `run(start)` calls `start(done)` only when idle, and returns whether it did; call `done` when the action settles.
 */
export function useSingleFlight() {
    const busy = useRef(false);
    return (start: (done: () => void) => void): boolean => {
        if (busy.current) return false;
        busy.current = true;
        start(() => {
            busy.current = false;
        });
        return true;
    };
}
