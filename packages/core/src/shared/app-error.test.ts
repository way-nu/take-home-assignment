import { describe, expect, it } from "vitest";
import { AppError, isAppError } from "./app-error";

describe("AppError", () => {
    it("takes its HTTP status from the contract", () => {
        const error = new AppError("document_not_found", "No document doc-x");
        expect(error).toMatchObject({ code: "document_not_found", status: 404, detail: "No document doc-x" });
        expect(new AppError("version_not_current", "x").status).toBe(409);
        expect(isAppError(error)).toBe(true);
        expect(isAppError(new Error("x"))).toBe(false);
    });
});
