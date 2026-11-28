import type { FieldType } from "@app/contracts";
import { AppError } from "../../shared/app-error";

export const valueNotFound = (id: string): AppError => new AppError("value_not_found", `No value with id ${id}`);

export const versionNotCurrent = (version: number): AppError =>
    new AppError("version_not_current", `v${version} isn't the current version; older versions are read-only`);

export const invalidCorrection = (type: FieldType, reason: string): AppError =>
    new AppError("invalid_correction", `Not a valid ${type}: ${reason}`);
