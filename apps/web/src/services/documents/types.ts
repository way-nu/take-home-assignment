import type {
    DocType,
    DocumentListItem,
    DocumentView,
    NewVersionResponse,
    RetryResponse,
    UploadResponse,
    VersionSummary,
} from "@app/contracts";

export type {
    DocType,
    DocumentListItem,
    DocumentView,
    NewVersionResponse,
    RetryResponse,
    UploadResponse,
    VersionSummary,
} from "@app/contracts";

export interface UploadInput {
    type: DocType;
    file: File;
    title?: string;
}

export interface DocumentsApi {
    list(): Promise<DocumentListItem[]>;
    get(id: string, version?: number): Promise<DocumentView>;
    versions(id: string): Promise<VersionSummary[]>;
    upload(input: UploadInput): Promise<UploadResponse>;
    uploadVersion(id: string, file: File): Promise<NewVersionResponse>;
    retry(id: string): Promise<RetryResponse>;
}
