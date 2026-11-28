import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: ["src/**/*.test.ts", "test/**/*.test.ts"],
        globalSetup: ["./test/global-setup.ts"],
        // One shared test database: files must not truncate under each other.
        fileParallelism: false,
    },
});
