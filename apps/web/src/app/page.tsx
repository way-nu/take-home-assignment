import type { Metadata } from "next";
import { COPY } from "@/modules/documents-list/constants";

// Set through Next's metadata: a client-side document.title is overwritten when the layout's metadata resolves.
export const metadata: Metadata = { title: COPY.pageTitle };

export { default } from "@/modules/documents-list";
