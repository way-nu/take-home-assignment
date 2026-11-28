export { MAX_UPLOAD_BYTES } from "@app/contracts";

/** Every PDF starts with these bytes; the file name and MIME type are never trusted. */
export const PDF_MAGIC = "%PDF-";

/** Longest title derived from a file name. */
export const MAX_DERIVED_TITLE_LENGTH = 200;
