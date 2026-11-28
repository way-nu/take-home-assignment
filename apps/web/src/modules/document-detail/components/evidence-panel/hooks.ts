"use client";

import type { ValueView } from "@app/contracts";
import { useEffect, useRef } from "react";
import { splitAtSpan } from "@/lib/highlight";

export function captionOf(selected: ValueView | null): string {
    if (!selected) return "Select a value to see its quote";
    if (!selected.evidenceSpan) return `No quote for ${selected.field}`;
    return `Showing quote for ${selected.field}`;
}

/** Splits the raw text around the selected value's span and scrolls the highlight into view when it moves. */
export function useEvidence(text: string, selected: ValueView | null) {
    const markRef = useRef<HTMLElement>(null);
    const parts = splitAtSpan(text, selected?.evidenceSpan ?? null);
    const key = parts ? `${selected?.id}` : null;

    useEffect(() => {
        if (key) markRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }, [key]);

    return { parts, markRef, caption: captionOf(selected) };
}
