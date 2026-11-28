import { ApiErrorBodySchema, type ApiErrorBody } from "@app/contracts";
import { isAppError, isDatabaseUnavailable } from "@app/core";
import type { ErrorRequestHandler, RequestHandler } from "express";

function send(res: Parameters<RequestHandler>[1], status: number, body: ApiErrorBody): void {
    res.status(status).json(ApiErrorBodySchema.parse(body));
}

/** body-parser marks a body it can't parse with type 'entity.parse.failed'. */
function isBodyParseError(err: unknown): boolean {
    return typeof err === "object" && err !== null && "type" in err && err.type === "entity.parse.failed";
}

export const notFoundHandler: RequestHandler = (req, res) => {
    send(res, 404, { error: "route_not_found", detail: `No route for ${req.method} ${req.path}` });
};

/**
 * The one place errors become responses. Known failures keep their code, an unreachable database is a 503, anything
 * else is a logged 500.
 */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
    if (isAppError(err)) {
        if (err.status >= 500) req.log.error({ err }, "app error");
        send(res, err.status, { error: err.code, detail: err.detail });
        return;
    }
    if (isBodyParseError(err)) {
        send(res, 422, { error: "validation_failed", detail: "Request body is not valid JSON" });
        return;
    }
    if (isDatabaseUnavailable(err)) {
        req.log.error({ err }, "database unavailable");
        send(res, 503, { error: "service_unavailable", detail: "The server can't reach its database right now" });
        return;
    }
    req.log.error({ err }, "unhandled error");
    send(res, 500, { error: "internal_error", detail: "Something went wrong" });
};
