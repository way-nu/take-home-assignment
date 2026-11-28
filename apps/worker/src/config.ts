import { z } from "zod";

const ConfigSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    DATABASE_URL: z
        .url({ protocol: /^postgres(ql)?$/ })
        .default("postgresql://postgres:postgres@localhost:5433/lomi-pdf-extractor"),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }).default("redis://localhost:6379"),
    GEMINI_API_KEY: z.string().trim().min(1, "GEMINI_API_KEY is required (https://aistudio.google.com/apikey)"),
    GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
    /** Must outlive the 60 s LLM timeout plus parsing. */
    LEASE_SECONDS: z.coerce.number().int().min(10).default(120),
    MAX_ATTEMPTS: z.coerce.number().int().min(1).default(3),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(2),
});

export type Config = z.infer<typeof ConfigSchema>;

/** Parses an environment. Throws with every invalid key listed so a bad deploy fails at boot. */
export function parseConfig(env: NodeJS.ProcessEnv): Config {
    const parsed = ConfigSchema.safeParse(env);
    if (!parsed.success) {
        throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
    }
    return parsed.data;
}

let cached: Config | undefined;

export function getConfig(): Config {
    cached ??= parseConfig(process.env);
    return cached;
}
