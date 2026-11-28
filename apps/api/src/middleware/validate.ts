import type { ErrorCode } from "@app/contracts";
import { AppError } from "@app/core";
import type { Request } from "express";
import { z, type ZodType } from "zod";

interface Schemas<P, Q, B> {
    params?: ZodType<P>;
    query?: ZodType<Q>;
    body?: ZodType<B>;
    /** A malformed id can't name a row: answer 404 with this code instead of 422. */
    notFound?: ErrorCode;
}

function parsePart<T>(
    schema: ZodType<T> | undefined,
    value: unknown,
    part: string,
    code: ErrorCode = "validation_failed",
): T {
    if (!schema) return undefined as T;
    const result = schema.safeParse(value);
    if (!result.success) {
        if (code !== "validation_failed") throw new AppError(code, "No such id");
        throw new AppError(code, `${part}: ${z.prettifyError(result.error).replace(/\n/g, "; ")}`);
    }
    return result.data;
}

/**
 * Validates params / query / body with contracts schemas; anything invalid is a 422 validation_failed, except params
 * when `notFound` is given (a bad id is a 404).
 */
export function validated<P = undefined, Q = undefined, B = undefined>(
    req: Request,
    schemas: Schemas<P, Q, B>,
): { params: P; query: Q; body: B } {
    return {
        params: parsePart(schemas.params, req.params, "params", schemas.notFound),
        query: parsePart(schemas.query, req.query, "query"),
        body: parsePart(schemas.body, req.body, "body"),
    };
}
