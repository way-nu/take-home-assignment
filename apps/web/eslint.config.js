import { next } from "@app/eslint-config/next";
import { defineConfig, globalIgnores } from "eslint/config";

// Playwright's output (its HTML report bundles minified trace-viewer code) isn't source.
export default defineConfig([...next, globalIgnores(["playwright-report/**", "test-results/**"])]);
