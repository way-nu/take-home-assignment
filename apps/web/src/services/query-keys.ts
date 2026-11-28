/** Every TanStack Query key in one place, so mutations invalidate exactly what they change. */
export const queryKeys = {
    documents: ["documents"] as const,
    document: (id: string) => ["documents", id] as const,
    documentVersion: (id: string, version: number | undefined) =>
        ["documents", id, "view", version ?? "current"] as const,
    versions: (id: string) => ["documents", id, "versions"] as const,
};
