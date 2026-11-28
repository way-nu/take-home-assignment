/** Shared by the API (producer) and the worker (consumer). */
export const EXTRACTION_QUEUE = "extraction";
export const EXTRACT_JOB = "extract";

export interface ExtractJobData {
    versionId: string;
}
