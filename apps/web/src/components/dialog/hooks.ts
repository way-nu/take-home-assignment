"use client";

import { useRef } from "react";

/**
 * The dialog is controlled (no Radix Trigger), so Radix doesn't know what opened it. Remember what had focus as it
 * opens, and hand focus back there when it closes.
 */
export function useReturnFocus() {
    const opener = useRef<HTMLElement | null>(null);
    return {
        onOpenAutoFocus: () => {
            const active = document.activeElement;
            opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
        },
        onCloseAutoFocus: (event: Event) => {
            const target = opener.current;
            opener.current = null;
            if (target?.isConnected) {
                event.preventDefault();
                target.focus();
            }
        },
    };
}
