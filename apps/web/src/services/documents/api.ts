import {
    DocumentListSchema,
    DocumentViewSchema,
    NewVersionResponseSchema,
    RetryResponseSchema,
    UploadResponseSchema,
    VersionListSchema,
} from "@app/contracts";
import { request } from "@/services/http";
import type { DocumentsApi } from "./types";

const path = (id: string): string => `/documents/${encodeURIComponent(id)}`;

export const documentsApi: DocumentsApi = {
    list: () => request("/documents", DocumentListSchema),
    get: (id, version) => request(`${path(id)}${version ? `?version=${version}` : ""}`, DocumentViewSchema),
    versions: (id) => request(`${path(id)}/versions`, VersionListSchema),
    upload: ({ type, file, title }) => {
        const form = new FormData();
        form.set("type", type);
        if (title) form.set("title", title);
        form.set("file", file);
        return request("/documents", UploadResponseSchema, { method: "POST", form });
    },
    uploadVersion: (id, file) => {
        const form = new FormData();
        form.set("file", file);
        return request(`${path(id)}/versions`, NewVersionResponseSchema, { method: "POST", form });
    },
    retry: (id) => request(`${path(id)}/retry`, RetryResponseSchema, { method: "POST" }),
};
