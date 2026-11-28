import { pino, type Logger } from "pino";
import type { Config } from "@/config";

/** Never log document text, prompts, LLM responses or secrets; they live in the database, not the logs. */
const REDACT_PATHS = ["*.apiKey", "*.GEMINI_API_KEY", "*.pdf", "*.parsedText", "*.prompt", "*.text"];

export function createLogger(config: Config): Logger {
    return pino({
        level: config.LOG_LEVEL,
        base: { service: "worker" },
        redact: { paths: REDACT_PATHS, censor: "[redacted]" },
        ...(config.NODE_ENV === "development" && { transport: { target: "pino-pretty" } }),
    });
}
