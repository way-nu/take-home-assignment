import { globalIgnores } from "eslint/config";
import { node } from "@app/eslint-config/base";

export default [globalIgnores(["src/generated/**"]), ...node];
