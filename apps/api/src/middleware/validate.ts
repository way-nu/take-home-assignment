import { AppError } from "@app/core";
import type { Request } from "express";
import { z, type ZodType } from "zod";

interface Schemas<P, Q, B> {
    params?: ZodType<P>;
    query?: ZodType<Q>;
    body?: ZodType<B>;
}

function parsePart<T>(schema: ZodType<T> | undefined, value: unknown, part: string): T {
    if (!schema) return undefined as T;
    const result = schema.safeParse(value);
    if (!result.success) {
        throw new AppError("validation_failed", `${part}: ${z.prettifyError(result.error).replace(/\n/g, "; ")}`);
    }
    return result.data;
}

/** Validates params / query / body with contracts schemas; anything invalid is a 422 validation_failed. */
export function validated<P = undefined, Q = undefined, B = undefined>(
    req: Request,
    schemas: Schemas<P, Q, B>,
): { params: P; query: Q; body: B } {
    return {
        params: parsePart(schemas.params, req.params, "params"),
        query: parsePart(schemas.query, req.query, "query"),
        body: parsePart(schemas.body, req.body, "body"),
    };
}
