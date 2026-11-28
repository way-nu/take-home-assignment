import { ExtractionFailure, LLM_TIMEOUT_MS, type LlmClient } from "@app/core";
import { GoogleGenAI } from "@google/genai";

/** The API's error body is JSON ({"error":{"status","message"}}); keep just "STATUS: message" for the UI. */
function describe(cause: unknown): string {
    const message = cause instanceof Error ? cause.message : String(cause);
    try {
        const body = JSON.parse(message) as { error?: { status?: string; message?: string } };
        if (body.error?.message) return `${body.error.status ?? "error"}: ${body.error.message}`;
    } catch {
        // not JSON: use the message as is
    }
    return message;
}

/**
 * LlmClient on Gemini: temperature 0, JSON output constrained by the request's JSON Schema, a 60 s timeout and no
 * retries (a failed run is a state the reviewer can retry). Errors never include the API key.
 */
export function createGeminiLlmClient(options: { apiKey: string; model: string }): LlmClient {
    const ai = new GoogleGenAI({ apiKey: options.apiKey });

    return {
        model: options.model,
        async generate(request) {
            let response;
            try {
                response = await ai.models.generateContent({
                    model: options.model,
                    contents: request.user,
                    config: {
                        systemInstruction: request.system,
                        temperature: 0,
                        responseMimeType: "application/json",
                        responseJsonSchema: request.responseSchema,
                        abortSignal: AbortSignal.timeout(LLM_TIMEOUT_MS),
                    },
                });
            } catch (cause) {
                const timedOut =
                    cause instanceof Error && (cause.name === "TimeoutError" || cause.name === "AbortError");
                if (timedOut) {
                    throw new ExtractionFailure(
                        "llm_timeout",
                        `Gemini didn't respond within ${LLM_TIMEOUT_MS / 1000} s`,
                        {
                            cause,
                        },
                    );
                }
                throw new ExtractionFailure("llm_error", `Gemini request failed: ${describe(cause)}`, { cause });
            }
            const text = response.text;
            if (!text) throw new ExtractionFailure("llm_bad_output", "Gemini returned an empty response");
            return {
                text,
                inputTokens: response.usageMetadata?.promptTokenCount ?? null,
                outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
            };
        },
    };
}
