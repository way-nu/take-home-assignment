import type { ErrorCode } from "@app/contracts";

/** Thrown by the live and the mock implementations alike, so screens never care which one ran. */
export class ApiError extends Error {
    constructor(
        readonly code: ErrorCode,
        readonly status: number,
        readonly detail: string,
    ) {
        super(`${code}: ${detail}`);
        this.name = "ApiError";
    }
}

export function errorCodeOf(error: unknown): ErrorCode {
    return error instanceof ApiError ? error.code : "internal_error";
}
