import { ERROR_STATUS, type ErrorCode } from "@app/contracts";

/**
 * A failure the API reports to the client as `{"error": code, "detail": detail}`. The HTTP status comes from the
 * contract's ERROR_STATUS map, so a code always goes out with the same status. Services throw these; only the API's
 * error handler turns them into responses.
 */
export class AppError extends Error {
    readonly status: number;

    constructor(
        readonly code: ErrorCode,
        readonly detail: string,
    ) {
        super(`${code}: ${detail}`);
        this.name = "AppError";
        this.status = ERROR_STATUS[code];
    }
}

export function isAppError(error: unknown): error is AppError {
    return error instanceof AppError;
}
