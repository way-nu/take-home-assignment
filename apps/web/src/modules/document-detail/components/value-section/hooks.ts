"use client";

import { useState } from "react";

export function useCollapsible(initiallyOpen = true) {
    const [open, setOpen] = useState(initiallyOpen);
    return { open, toggle: () => setOpen((value) => !value) };
}
