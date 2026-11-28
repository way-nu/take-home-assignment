# Backend checkpoints

The backend is built in five checkpoints. Each one is end to end: code, migrations, tests, docker compose, and (from
CP2) the UI switched from mock data to the real API for the endpoints that exist. After each checkpoint the work
stops: you run the "Verify" steps, commit, and say continue.

Status: ✅ done · 🔄 in progress · ⏳ next

| #   | Checkpoint                         | Status |
| --- | ---------------------------------- | ------ |
| CP1 | Data foundation                    | ✅     |
| CP2 | Documents API + upload             | ✅     |
| CP3 | Extraction worker                  | ✅     |
| CP4 | Review + carry-over, full UI on API | ✅     |
| CP5 | Resilience checks + README         | ⏳ next |

---

## CP1 · Data foundation

Everything else stands on this: the schema, the database client and the shared core pieces.

- `packages/db`: Prisma 7 schema from LLD.md, the first migration (with the hand-written partial unique indexes and
  the `set_updated_at` trigger), `createDb(url)` with the soft-delete read filter, an idempotent seed (v1 of each
  fixture, status `queued`).
- `packages/core`: `shared/` only: `AppError`, the `DbClient` type, `SYSTEM_USER_ID` / `Actor`.
- `apps/api`: builds the db client in `container.ts`; the error handler maps `AppError`s.
- docker compose: a `migrate` service (migrate deploy + seed, then exits) that api waits for.
- Tests: integration tests against a separate test database (`lomi-pdf-extractor-test`, created automatically):
  migration shape, partial uniques, trigger, soft-delete filter, seed idempotency.

Verify:

1. `docker compose up --build`: `migrate` exits 0, api and web come up.
2. `PGPASSWORD=postgres psql -h localhost -p 5433 -U postgres -d lomi-pdf-extractor -c '\dt'`: 5 tables, and
   `select id, status from document_version;` shows 3 queued versions.
3. `docker compose run --rm migrate` again: still 3 versions (seed is idempotent).
4. `pnpm turbo lint typecheck test`.

## CP2 · Documents API + upload

- `core/modules/documents`: repository + service for list, get (with `?version`), versions, progress, upload, new
  version (supersede), retry. Mappers to the contracts types.
- `adapters/bullmq`: the `JobQueue` producer (jobId = versionId), enqueued after commit.
- `apps/api`: routes for every documents endpoint, `validate()` and the multer upload middleware (10 MB, `%PDF-`),
  every response parsed through its contracts schema.
- UI: the documents endpoints switch to the real API (`NEXT_PUBLIC_MOCK_API=false`).
- Tests: supertest for every endpoint and each error code; Playwright `live`: upload shows up queued; superseding.

Verify: upload from the UI, the row appears as Queued (nothing extracts yet); upload a new version, the old one is
superseded in the history; error cases (txt file, 11 MB file).

## CP3 · Extraction worker

- `core/modules/extraction`: prompt, validate (verbatim evidence, value backed by evidence, gap codes), diff
  (carry-over classification), claim, lease extension, fenced commit, reconcile.
- `adapters`: Gemini `LlmClient`, unpdf `PdfParser`, fakes for tests.
- `apps/worker`: BullMQ processor + reconciler (boot + every 30 s), compose service.
- Tests: the LLD unit table (fixtures' real text → expected values, the one gap, the traps) and integration tests 9–13
  (fast upload, double run, flush recovery, failure → retry, supersede mid-run). One optional smoke test hits Gemini.

Verify: upload the lease in the UI, it goes queued → extracting → extracted with Gemini's values and quotes
highlighted; the market report shows the `median_household_income` gap; a bad `GEMINI_API_KEY` gives a failed state
with Retry.

## CP4 · Review + carry-over, full UI on the API

- `core/modules/reviews`: approve / correct (normalised), review state, version-not-current guard.
- `POST /values/:id/review`; carry-over copies reviews in the worker's commit.
- UI: everything on the real API; the mock stays available behind the flag.
- Tests: review endpoint + errors; Playwright `live`: the full upload → extract → review → v2 → carry-over flow.

Verify: review invoice v1 (approve four, correct the vendor), upload `invoice-001.v2.pdf`: two pending beside v1's
values, three carried over.

## CP5 · Resilience checks + README

- The LLD's manual checks scripted where possible: kill the worker mid-extraction, `FLUSHALL` + restart, double retry,
  race of two v2 uploads.
- README: how to run, the decisions the brief left open, what was cut.
- Final pass: security (helmet, limits, redaction), image sizes, all tests green.

Verify: the LLD "Manual checks" list.
