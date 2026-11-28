import { FEATURE_FLAGS } from "@/config/feature-flags";
import type { DocumentsApi } from "./documents/types";
import type { ValuesApi } from "./values/types";

export interface Api {
    documents: DocumentsApi;
    values: ValuesApi;
}

let implementation: Promise<Api> | undefined;

/**
 * The one place that knows about mocks. With the mockApi flag on, calls go to src/mock-data; otherwise to the real
 * API. Loaded on first use, so a real-API build never downloads the mock code.
 */
function load(): Promise<Api> {
    implementation ??= FEATURE_FLAGS.mockApi
        ? import("@/mock-data").then((m) => m.mockApi)
        : Promise.all([import("./documents/api"), import("./values/api")]).then(([d, v]) => ({
              documents: d.documentsApi,
              values: v.valuesApi,
          }));
    return implementation;
}

export const api: Api = {
    documents: {
        list: async () => (await load()).documents.list(),
        get: async (id, version) => (await load()).documents.get(id, version),
        versions: async (id) => (await load()).documents.versions(id),
        upload: async (input) => (await load()).documents.upload(input),
        uploadVersion: async (id, file) => (await load()).documents.uploadVersion(id, file),
        retry: async (id) => (await load()).documents.retry(id),
    },
    values: {
        review: async (valueId, body) => (await load()).values.review(valueId, body),
    },
};

export { ApiError, errorCodeOf } from "./api-error";
export { queryKeys } from "./query-keys";
