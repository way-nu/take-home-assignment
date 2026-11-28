import { AppError } from "@app/core";
import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { errorHandler } from "./error-handler";

function fakeResponse() {
    const res = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res);
    return res;
}

const req = { log: { error: vi.fn() } } as unknown as Request;
const next = vi.fn() as NextFunction;

describe("errorHandler", () => {
    it("sends an AppError's code, status and detail", () => {
        const res = fakeResponse();
        errorHandler(
            new AppError("not_retryable", "Only failed versions can be retried"),
            req,
            res as unknown as Response,
            next,
        );
        expect(res.status).toHaveBeenCalledWith(409);
        expect(res.json).toHaveBeenCalledWith({
            error: "not_retryable",
            detail: "Only failed versions can be retried",
        });
    });

    it("hides unknown errors behind internal_error and logs them", () => {
        const res = fakeResponse();
        errorHandler(new Error("db password is hunter2"), req, res as unknown as Response, next);
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({ error: "internal_error", detail: "Something went wrong" });
        expect(req.log.error).toHaveBeenCalled();
    });
});
