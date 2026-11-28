export interface LlmRequest {
    system: string;
    user: string;
    /** JSON Schema the response must follow (structured output). */
    responseSchema: object;
}

export interface LlmResponse {
    /** The model's raw text, expected to be JSON. Stored on the attempt before anything is validated. */
    text: string;
    inputTokens: number | null;
    outputTokens: number | null;
}

/** One call, temperature 0, structured JSON, a 60 s timeout, no retries. Throws ExtractionFailure on failure. */
export interface LlmClient {
    readonly model: string;
    generate(request: LlmRequest): Promise<LlmResponse>;
}

export interface PdfParser {
    /** All pages' text, merged, exactly as the library returns it (never trimmed: offsets must stay valid). */
    extractText(pdf: Uint8Array): Promise<string>;
}
