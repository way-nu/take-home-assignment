"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { OfflineBanner } from "@/components/offline-banner";
import { useProviders } from "./hooks";

export function Providers({ children }: { children: ReactNode }) {
    const client = useProviders();
    return (
        <QueryClientProvider client={client}>
            <OfflineBanner />
            {children}
        </QueryClientProvider>
    );
}
