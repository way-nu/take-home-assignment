/**
 * Feature flags. NEXT_PUBLIC_* values are inlined by Next at build time, so a flag is fixed per build.
 *
 * mockApi: `NEXT_PUBLIC_MOCK_API=true` serves every API call from src/mock-data in the browser (no backend, no
 * Gemini key). Anything else, including unset, calls the real API through /api.
 */
export const FEATURE_FLAGS = {
    mockApi: process.env.NEXT_PUBLIC_MOCK_API === "true",
} as const;
