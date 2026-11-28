import { ApiErrorBodySchema } from "@app/contracts";
import type { ZodType } from "zod";
import { ApiError } from "./api-error";

const BASE = "/api";

interface RequestOptions {
    method?: "GET" | "POST";
    json?: unknown;
    form?: FormData;
}

/** The only fetch in the app: same-origin /api (rewritten to the Express service), every response parsed. */
export async function request<T>(path: string, schema: ZodType<T>, options: RequestOptions = {}): Promise<T> {
    const init: RequestInit = { method: options.method ?? "GET", headers: { accept: "application/json" } };
    if (options.json !== undefined) {
        init.body = JSON.stringify(options.json);
        init.headers = { ...init.headers, "content-type": "application/json" };
    } else if (options.form) {
        init.body = options.form;
    }

    let response: Response;
    try {
        response = await fetch(`${BASE}${path}`, init);
    } catch {
        throw new ApiError("internal_error", 0, "Network request failed");
    }

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        const parsed = ApiErrorBodySchema.safeParse(body);
        if (parsed.success) throw new ApiError(parsed.data.error, response.status, parsed.data.detail);
        throw new ApiError("internal_error", response.status, "Unexpected error response");
    }
    return schema.parse(body);
}
