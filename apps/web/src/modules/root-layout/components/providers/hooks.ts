"use client";

import { QueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ApiError } from "@/services";
import { FEATURE_FLAGS } from "@/config/feature-flags";

const MAX_SERVER_ERROR_RETRIES = 2;
const MAX_RETRY_DELAY_MS = 10_000;

/** Network drops (status 0) retry until the connection is back; 5xx a couple of times; 4xx never. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
    if (!(error instanceof ApiError)) return failureCount < MAX_SERVER_ERROR_RETRIES;
    if (error.status === 0) return true;
    return error.status >= 500 && failureCount < MAX_SERVER_ERROR_RETRIES;
}

export function retryDelay(attempt: number): number {
    return Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS);
}

export function createQueryClient(): QueryClient {
    return new QueryClient({
        defaultOptions: {
            queries: { retry: shouldRetry, retryDelay, refetchOnReconnect: true, staleTime: 1000 },
            // Mutations aren't retried (an upload must not run twice); TanStack pauses them while offline.
            mutations: { retry: false },
        },
    });
}

export function useProviders(): QueryClient {
    const [client] = useState(createQueryClient);

    useEffect(() => {
        if (!FEATURE_FLAGS.mockApi) return;
        void import("@/mock-data").then(({ installMockControls }) => installMockControls());
    }, []);

    return client;
}
