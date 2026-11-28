import { InMemoryJobQueue } from "@app/adapters/fakes";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { parseConfig } from "@/config";
import { createContainer } from "@/container";
import { createTestApp } from "./support";

const { app, queue, container } = createTestApp();

afterAll(async () => {
    await container.close();
});

describe("GET /health", () => {
    it("returns 200 ok", async () => {
        const res = await request(app).get("/health");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: "ok" });
    });

    it("echoes the request id it was given", async () => {
        const res = await request(app).get("/health").set("x-request-id", "req-123");

        expect(res.headers["x-request-id"]).toBe("req-123");
    });
});

describe("GET /health/ready", () => {
    it("is 200 when Postgres and Redis both answer", async () => {
        const res = await request(app).get("/health/ready");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: "ok", checks: { postgres: "ok", redis: "ok" } });
    });

    it("is 503 and names Redis when Redis is down", async () => {
        queue.down = true;
        try {
            const res = await request(app).get("/health/ready");

            expect(res.status).toBe(503);
            expect(res.body).toEqual({ status: "unavailable", checks: { postgres: "ok", redis: "down" } });
        } finally {
            queue.down = false;
        }
    });

    it("is 503 and names Postgres when Postgres is unreachable; /health stays 200, requests get 503", async () => {
        const config = parseConfig({
            NODE_ENV: "test",
            LOG_LEVEL: "silent",
            DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:1/unreachable",
        });
        const broken = createContainer(config, { queue: new InMemoryJobQueue() });
        const brokenApp = createApp(broken);
        try {
            const ready = await request(brokenApp).get("/health/ready");
            expect(ready.status).toBe(503);
            expect(ready.body).toEqual({ status: "unavailable", checks: { postgres: "down", redis: "ok" } });
            expect((await request(brokenApp).get("/health")).status).toBe(200);
            const list = await request(brokenApp).get("/documents");
            expect([list.status, list.body.error]).toEqual([503, "service_unavailable"]);
        } finally {
            await broken.close();
        }
    });
});

describe("errors", () => {
    it("returns 404 route_not_found for an unknown route", async () => {
        const res = await request(app).get("/nope");

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: "route_not_found", detail: "No route for GET /nope" });
    });

    it("returns 422 validation_failed for a malformed JSON body", async () => {
        const res = await request(app).post("/health").set("content-type", "application/json").send('{"bad');

        expect(res.status).toBe(422);
        expect(res.body).toEqual({ error: "validation_failed", detail: "Request body is not valid JSON" });
    });
});
