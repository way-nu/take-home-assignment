-- CreateEnum
CREATE TYPE "doc_type" AS ENUM ('invoice', 'lease', 'market_report');

-- CreateEnum
CREATE TYPE "version_status" AS ENUM ('queued', 'extracting', 'extracted', 'failed', 'superseded');

-- CreateEnum
CREATE TYPE "field_type" AS ENUM ('string', 'date', 'money', 'number', 'percent');

-- CreateEnum
CREATE TYPE "change_status" AS ENUM ('new', 'unchanged', 'changed');

-- CreateEnum
CREATE TYPE "review_action" AS ENUM ('approve', 'correct');

-- CreateEnum
CREATE TYPE "attempt_outcome" AS ENUM ('succeeded', 'failed', 'discarded_superseded', 'discarded_stale');

-- CreateTable
CREATE TABLE "document" (
    "id" TEXT NOT NULL,
    "type" "doc_type" NOT NULL,
    "title" TEXT,
    "current_version_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "deleted_at" TIMESTAMPTZ,
    "deleted_by" UUID,

    CONSTRAINT "document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_version" (
    "id" UUID NOT NULL,
    "document_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "file_name" TEXT NOT NULL,
    "pdf" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "parsed_text" TEXT,
    "status" "version_status" NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lease_until" TIMESTAMPTZ,
    "error" TEXT,
    "extracted_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "deleted_at" TIMESTAMPTZ,
    "deleted_by" UUID,

    CONSTRAINT "document_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extraction_attempt" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "prompt" JSONB NOT NULL,
    "raw_response" JSONB,
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "outcome" "attempt_outcome",
    "error" TEXT,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "deleted_at" TIMESTAMPTZ,
    "deleted_by" UUID,

    CONSTRAINT "extraction_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "extracted_value" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "field" TEXT NOT NULL,
    "field_type" "field_type" NOT NULL,
    "value" JSONB,
    "evidence" TEXT,
    "evidence_start" INTEGER,
    "evidence_end" INTEGER,
    "gap_code" TEXT,
    "gap_reason" TEXT,
    "change_status" "change_status" NOT NULL,
    "previous_value_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "deleted_at" TIMESTAMPTZ,
    "deleted_by" UUID,

    CONSTRAINT "extracted_value_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review" (
    "id" UUID NOT NULL,
    "value_id" UUID NOT NULL,
    "action" "review_action" NOT NULL,
    "corrected_value" JSONB,
    "note" TEXT,
    "carried_from_review_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
    "deleted_at" TIMESTAMPTZ,
    "deleted_by" UUID,

    CONSTRAINT "review_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_current_version_id_key" ON "document"("current_version_id");

-- CreateIndex
CREATE INDEX "document_version_status_lease_until_idx" ON "document_version"("status", "lease_until");

-- CreateIndex
CREATE INDEX "document_version_document_id_idx" ON "document_version"("document_id");

-- CreateIndex
CREATE UNIQUE INDEX "extraction_attempt_version_id_attempt_key" ON "extraction_attempt"("version_id", "attempt");

-- CreateIndex
CREATE INDEX "extracted_value_version_id_idx" ON "extracted_value"("version_id");

-- CreateIndex
CREATE INDEX "review_value_id_created_at_idx" ON "review"("value_id", "created_at");

-- AddForeignKey
ALTER TABLE "document_version" ADD CONSTRAINT "document_version_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extraction_attempt" ADD CONSTRAINT "extraction_attempt_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "document_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracted_value" ADD CONSTRAINT "extracted_value_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "document_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "extracted_value" ADD CONSTRAINT "extracted_value_previous_value_id_fkey" FOREIGN KEY ("previous_value_id") REFERENCES "extracted_value"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review" ADD CONSTRAINT "review_value_id_fkey" FOREIGN KEY ("value_id") REFERENCES "extracted_value"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------------------------
-- Hand-written: things Prisma can't express.
-- ---------------------------------------------------------------------------------------------------------------

-- Uniques count live rows only, so a soft-deleted row never blocks a re-insert.
CREATE UNIQUE INDEX "document_version_doc_version_live"
    ON "document_version" ("document_id", "version") WHERE "deleted_at" IS NULL;

-- One value per field per version: a second extraction run can't duplicate values.
CREATE UNIQUE INDEX "extracted_value_version_field_live"
    ON "extracted_value" ("version_id", "field") WHERE "deleted_at" IS NULL;

-- updated_at for raw SQL updates too (Prisma's @updatedAt only runs through the client).
CREATE FUNCTION "set_updated_at"() RETURNS trigger AS $$
BEGIN
    NEW."updated_at" = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "set_updated_at" BEFORE UPDATE ON "document"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
CREATE TRIGGER "set_updated_at" BEFORE UPDATE ON "document_version"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
CREATE TRIGGER "set_updated_at" BEFORE UPDATE ON "extraction_attempt"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
CREATE TRIGGER "set_updated_at" BEFORE UPDATE ON "extracted_value"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
CREATE TRIGGER "set_updated_at" BEFORE UPDATE ON "review"
    FOR EACH ROW EXECUTE FUNCTION "set_updated_at"();
