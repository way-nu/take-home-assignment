import type { LlmClient, LlmRequest, LlmResponse } from "@app/core";

type Script = (request: LlmRequest) => Promise<string> | string;

/** Answers with scripted JSON (or throws), and records every request. Tests never call Gemini. */
export class FakeLlmClient implements LlmClient {
    readonly model = "fake-llm";
    readonly requests: LlmRequest[] = [];

    constructor(private script: Script) {}

    respondWith(script: Script): void {
        this.script = script;
    }

    async generate(request: LlmRequest): Promise<LlmResponse> {
        this.requests.push(request);
        return { text: await this.script(request), inputTokens: 100, outputTokens: 50 };
    }
}
