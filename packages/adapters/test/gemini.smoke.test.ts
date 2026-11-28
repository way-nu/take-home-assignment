import { readFileSync } from "node:fs";
import path from "node:path";
import { FIELD_DEFS } from "@app/contracts";
import { buildPrompt, validateExtraction } from "@app/core";
import { describe, expect, it } from "vitest";
import { createGeminiLlmClient } from "../src/gemini/llm-client";
import { createUnpdfParser } from "../src/unpdf/pdf-parser";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const apiKey = process.env.GEMINI_API_KEY;

/** The one test that calls Gemini, and only when GEMINI_API_KEY is set: `GEMINI_API_KEY=... pnpm vitest run smoke`. */
describe.skipIf(!apiKey)("Gemini smoke test", () => {
    it("extracts every lease field with a verbatim quote (no gaps)", { timeout: 90_000 }, async () => {
        const text = await createUnpdfParser().extractText(
            readFileSync(path.join(ROOT, "fixtures/documents/lease-excerpt-001.pdf")),
        );
        const llm = createGeminiLlmClient({
            apiKey: apiKey ?? "",
            model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
        });
        const response = await llm.generate(buildPrompt("lease", FIELD_DEFS.lease, text));
        const values = validateExtraction(response.text, FIELD_DEFS.lease, text);
        expect(values.filter((v) => v.gap).map((v) => [v.field, v.gap?.code])).toEqual([]);
        expect(values.find((v) => v.field === "tenant_name")?.value).toBe("Dana Okafor");
    });
});
