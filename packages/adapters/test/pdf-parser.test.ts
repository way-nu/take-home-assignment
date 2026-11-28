import { readFileSync } from "node:fs";
import path from "node:path";
import { parsedText } from "@app/core/testing";
import { describe, expect, it } from "vitest";
import { createUnpdfParser } from "../src/unpdf/pdf-parser";

const FIXTURES = path.resolve(import.meta.dirname, "../../../fixtures/documents");
const FILES = ["invoice-001.pdf", "invoice-001.v2.pdf", "lease-excerpt-001.pdf", "market-report-excerpt-001.pdf"];

describe("unpdf parser", () => {
    it("produces exactly the text core's extraction tests are written against", async () => {
        const parser = createUnpdfParser();
        for (const file of FILES) {
            expect(await parser.extractText(readFileSync(path.join(FIXTURES, file))), file).toBe(parsedText(file));
        }
    });
});
