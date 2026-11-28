import { DOC_TYPE_LABELS, type DocType, type FieldDef } from "@app/contracts";
import { z } from "zod";
import type { LlmRequest } from "./ports";

export const SYSTEM_PROMPT = `You extract fields from a document for human review.
1. Return exactly one entry per requested field.
2. Only use values explicitly stated in the document. Don't compute, infer, convert or guess.
3. evidence = one contiguous passage copied character for character from the document that states the value,
   including its label when the label is next to it ("Total Due: $5,230.29", not "$5,230.29"). Never reword, reorder,
   shorten or join separate parts: if the document says "the sum of $3,525.00 as a security deposit", quote exactly
   that, not "security deposit of $3,525.00". Don't fix typos, casing or spacing.
4. If the field isn't stated: found=false, value=null, evidence=null, gap_reason=a short explanation of why.
5. Formats: date YYYY-MM-DD, money as a plain number "5230.29" plus its currency code, percent "4.2", number "24".
6. Pick the value the field asks for, not a nearby one (a subtotal isn't the total, last quarter isn't this quarter).`;

/** What the model must return. Every property is required; "not found" is null, never a missing key. */
export function outputSchema(fieldNames: readonly string[]) {
    return z
        .object({
            fields: z.array(
                z.object({
                    field: z.string(),
                    found: z.boolean(),
                    value: z.string().nullable(),
                    currency: z.string().nullable(),
                    evidence: z.string().nullable(),
                    gap_reason: z.string().nullable(),
                }),
            ),
        })
        .describe(`One entry for each of: ${fieldNames.join(", ")}`);
}

export type ModelOutput = z.infer<ReturnType<typeof outputSchema>>;

const nullable = (type: string) => ({ anyOf: [{ type }, { type: "null" }] });

/** The same shape as JSON Schema, for Gemini's structured output. */
function responseJsonSchema(fieldNames: readonly string[]): object {
    return {
        type: "object",
        properties: {
            fields: {
                type: "array",
                items: {
                    type: "object",
                    properties: {
                        field: { type: "string", enum: [...fieldNames] },
                        found: { type: "boolean" },
                        value: nullable("string"),
                        currency: nullable("string"),
                        evidence: nullable("string"),
                        gap_reason: nullable("string"),
                    },
                    required: ["field", "found", "value", "currency", "evidence", "gap_reason"],
                },
            },
        },
        required: ["fields"],
    };
}

/** The exact stored text goes to the model, so its quotes can be checked against the same characters. */
export function buildPrompt(type: DocType, fields: readonly FieldDef[], parsedText: string): LlmRequest {
    const list = fields.map((f) => `- ${f.field} (${f.type}): ${f.description}`).join("\n");
    return {
        system: SYSTEM_PROMPT,
        user: `Document type: ${DOC_TYPE_LABELS[type]}\nFields to extract:\n${list}\n\n<document>\n${parsedText}\n</document>`,
        responseSchema: responseJsonSchema(fields.map((f) => f.field)),
    };
}
