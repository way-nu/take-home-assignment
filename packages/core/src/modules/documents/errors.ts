import { AppError } from "../../shared/app-error";

export const documentNotFound = (id: string): AppError =>
    new AppError("document_not_found", `No document with id ${id}`);

export const versionNotFound = (id: string, version: number): AppError =>
    new AppError("document_not_found", `Document ${id} has no version ${version}`);

export const notAPdf = (): AppError => new AppError("not_a_pdf", "The file doesn't start with %PDF-");

export const fileTooLarge = (limitBytes: number): AppError =>
    new AppError("file_too_large", `PDFs can be up to ${limitBytes / (1024 * 1024)} MB`);

export const notRetryable = (status: string): AppError =>
    new AppError("not_retryable", `Only a failed version can be retried; the latest version is ${status}`);
