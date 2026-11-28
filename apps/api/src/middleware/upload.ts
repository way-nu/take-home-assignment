import { MAX_UPLOAD_BYTES } from "@app/contracts";
import { AppError, type UploadFile } from "@app/core";
import type { Request, RequestHandler } from "express";
import multer from "multer";

/** Memory storage: the bytes go straight into the database row; nothing touches the filesystem. */
const parser = multer({
    storage: multer.memoryStorage(),
    // busboy decodes filenames as latin1 by default, which garbles anything non-ASCII.
    defParamCharset: "utf8",
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 },
}).single("file");

/** Parses `multipart/form-data` with one `file` field; size and count limits become API errors. */
export const uploadPdf: RequestHandler = (req, res, next) => {
    parser(req, res, (err: unknown) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return next(new AppError("file_too_large", `PDFs can be up to ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB`));
            }
            return next(new AppError("validation_failed", `file: ${err.message}`));
        }
        return next(err);
    });
};

export function uploadedFile(req: Request): UploadFile {
    if (!req.file) throw new AppError("validation_failed", "file: a PDF is required in the `file` field");
    return { fileName: req.file.originalname, bytes: req.file.buffer };
}
