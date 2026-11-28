import {
    DocumentListSchema,
    DocumentParamsSchema,
    DocumentQuerySchema,
    DocumentViewSchema,
    NewVersionResponseSchema,
    ProgressSchema,
    RetryResponseSchema,
    UploadRequestSchema,
    UploadResponseSchema,
    VersionListSchema,
} from "@app/contracts";
import type { DocumentsService } from "@app/core";
import { Router } from "express";
import { uploadedFile, uploadPdf } from "@/middleware/upload";
import { validated } from "@/middleware/validate";

/** HTTP only: validate, call the service, send the contract-parsed result. */
export function documentsRouter(documents: DocumentsService): Router {
    const router = Router();

    router.post("/documents", uploadPdf, async (req, res) => {
        const { body } = validated(req, { body: UploadRequestSchema });
        const result = await documents.upload({ ...body, ...uploadedFile(req) });
        res.status(202).json(UploadResponseSchema.parse(result));
    });

    router.get("/documents", async (_req, res) => {
        res.json(DocumentListSchema.parse(await documents.list()));
    });

    router.get("/documents/:id", async (req, res) => {
        const { params, query } = validated(req, { params: DocumentParamsSchema, query: DocumentQuerySchema });
        res.json(DocumentViewSchema.parse(await documents.get(params.id, query.version)));
    });

    router.get("/documents/:id/versions", async (req, res) => {
        const { params } = validated(req, { params: DocumentParamsSchema });
        res.json(VersionListSchema.parse(await documents.versions(params.id)));
    });

    router.get("/documents/:id/progress", async (req, res) => {
        const { params } = validated(req, { params: DocumentParamsSchema });
        res.json(ProgressSchema.parse(await documents.progress(params.id)));
    });

    router.post("/documents/:id/versions", uploadPdf, async (req, res) => {
        const { params } = validated(req, { params: DocumentParamsSchema });
        const result = await documents.uploadVersion(params.id, uploadedFile(req));
        res.status(202).json(NewVersionResponseSchema.parse(result));
    });

    router.post("/documents/:id/retry", async (req, res) => {
        const { params } = validated(req, { params: DocumentParamsSchema });
        res.status(202).json(RetryResponseSchema.parse(await documents.retry(params.id)));
    });

    return router;
}
