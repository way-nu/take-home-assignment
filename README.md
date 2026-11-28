# Extract Review

Upload a PDF, Gemini extracts the fields for its document type, each with the exact quote it came from, and a reviewer
approves or corrects every value beside that quote. When a revised version of a document arrives, reviews carry over
wherever the evidence didn't change, so only what actually changed comes back for review.

The assignment is in [BRIEF.md](./BRIEF.md). Design notes: [HLD.md](./HLD.md) (architecture, decisions, failure cases)
and [LLD.md](./LLD.md) (schema, queries, extraction rules, expected results on the fixtures).

## Run it

```sh
cp .env.example .env          # then set GEMINI_API_KEY (free key: https://aistudio.google.com/apikey)
docker compose up --build
```

Open http://localhost:3000. Compose starts Postgres and Redis, runs migrations, seeds version 1 of the three fixture
documents as `queued`, and the worker extracts them within a few seconds. Only `GEMINI_API_KEY` needs setting; every
other key has a default.

What to click first:

1. **Market report**: the `median_household_income` gap sits at the top with its reason. Click any value to see its
   quote highlighted in the document text. Approve one, correct one (try `$1,990`, then something that isn't money).
2. **Invoice**: approve four values, correct `vendor_name` to "Meridian Office Supplies LLC". Then **Upload new
   version** with `fixtures/documents/invoice-001.v2.pdf`. A "v2 is extracting" banner shows while you stay on v1;
   then the page moves to v2: exactly `due_date` and `total_amount` are pending, each beside v1's value and review, and
   the other three are carried over (the vendor correction included). v1 stays readable, read-only, from the history.
3. **Upload** anything: a `.txt` renamed to `.pdf` is rejected (the API checks the `%PDF-` bytes, not the name).

To see a failure, run the worker with a bad key (`GEMINI_API_KEY=bad docker compose up -d worker`), upload, and watch it
go to Failed with the error and a Retry button; `docker compose up -d worker` restores it.

### Developing

```sh
corepack enable && pnpm install
docker compose up -d postgres redis
pnpm --filter @app/db migrate:deploy && pnpm --filter @app/db seed
pnpm dev                                         # api :4000, worker, web :3000 (hot reload)
NEXT_PUBLIC_MOCK_API=true pnpm --filter web dev --port 3100  # the UI alone, on mock data (3100: compose's web owns 3000)
```

The api and worker read `apps/api/.env` and `apps/worker/.env`; the web reads `apps/web/.env.local`. Copy each
`.env.example` to that name. Only the worker's needs a value you have to supply (the Gemini key); everything else has a
default.

### Tests

```sh
pnpm turbo lint typecheck test           # needs postgres (5433) + redis from compose
pnpm --filter web e2e --project=mock     # Playwright, every UI state on mock data
pnpm --filter web e2e --project=live     # Playwright against `docker compose up` (calls Gemini)
./scripts/resilience-checks.sh           # the brief's failure behaviours against the running stack
```

The db, api and worker tests run `prisma migrate deploy` on their own test database in a global setup. Prisma downloads
its migration engine on first run, so run the tests once while online (it's cached after that).

What's tested is what's most likely to break: evidence validation against the fixtures' real parsed text (paraphrased
quotes, a real quote with the wrong number, the subtotal mistaken for the total, a quote split across lines), carry-over
classification on the real v1/v2 text, the fenced commit (two workers, a new upload mid-run), crash and `FLUSHALL`
recovery, retry races, every API error code, and the full upload → review → v2 → carry-over flow in a browser. Tests
never call Gemini, except one smoke test that runs only when `GEMINI_API_KEY` is set.

## Layout

A pnpm + Turborepo monorepo. Business rules live once in `packages/core`; the apps are thin edges around it.

```
apps/
  api/        Express 5: routes, validation, error mapping. Never parses a PDF or calls the LLM.
  worker/     BullMQ consumer + reconciler. One call into core per job.
  web/        Next.js 16 review UI (TanStack Query, CSS Modules). Talks only to the API through a /api rewrite.
packages/
  contracts/  zod schemas for every request/response, error codes, field definitions, normalisers. Shared by api and web.
  core/       modules: documents, extraction, reviews (service + repository + ports + pure logic).
  adapters/   implementations of core's ports, one entry point each: bullmq, gemini, unpdf, plus test fakes.
  db/         Prisma 7 schema, migrations (with hand-written SQL), client, seed.
  tsconfig/ eslint-config/
fixtures/     as provided; read by the seed and the tests.
scripts/      resilience-checks.sh
```

Why this split: the API and the worker run the same business logic (documents, extraction, reviews), so it lives in one
package both import. Everything external (LLM, PDF parser, queue) sits behind a port, so tests swap in a scripted model
and an in-memory queue, and the API literally can't reach the LLM: it imports only the queue adapter. `contracts` is
the one package the UI shares with the backend, so a contract change fails `tsc` on both sides. `turbo.json` wires
`generate → build/typecheck/test/lint` per package (Prisma's client is generated first).

## Schema

```
document 1─* document_version 1─* extracted_value 1─* review
                │                        │
                └─* extraction_attempt    └─ previous_value_id → the baseline version's value (when changed)
document.current_version_id → the last version that finished extracting
```

- **document_version** is immutable: the PDF bytes, its sha256, the `parsed_text` (stored once; every evidence check
  and highlight for version N uses version N's text, forever), and its job state: `status`, `attempts` (the fencing
  token), `lease_until`, `error`. There's no separate job table because a version has exactly one extraction lifecycle.
- **extraction_attempt** logs every run: the prompt, the raw response, tokens, outcome (`succeeded`, `failed`,
  `discarded_superseded`, `discarded_stale`).
- **extracted_value** belongs to one version and one field: the value (JSON; money is a decimal string + currency, never
  a float) or a gap (`gap_code` + `gap_reason`), the quote and its offsets into `parsed_text`, and `change_status`
  (`new` / `unchanged` / `changed`) against the previous extracted version.
- **review** is append-only: `approve`, or `correct` with a corrected value and an optional note. The latest review
  wins. A carried-over review is a copy pointing at the original (`carried_from_review_id`).
- Every table has created/updated/deleted at + by (all `*_by` are a system user until auth exists). Nothing is
  hard-deleted; uniques that matter are partial indexes on live rows, e.g. one value per (version, field).

Corrections live **beside** the extracted value, not over it: the model's answer and the person's answer stay separate,
the UI shows "Extracted as …" under a correction, and carry-over can compare what the model said in both versions.

## How extraction is coordinated

**Postgres owns every piece of state a user can see** (documents, versions, values, reviews, job status, errors,
attempts). **Redis only carries `{versionId}` messages** (BullMQ, `jobId = versionId`, no job history kept).

1. **Upload**: one transaction writes the document and version (`queued`), then the job is enqueued after commit and the
   API answers 202. The enqueue is bounded to 2 s; if Redis is down the upload still succeeds and the version stays
   `queued` for the reconciler.
2. **Claim**: `UPDATE … SET status='extracting', attempts=attempts+1, lease_until=now()+120s WHERE status='queued'`.
   Zero rows means someone else has it, or it was superseded. The returned `attempts` is the run's fencing token.
3. **Run**: parse the PDF once, call Gemini (60 s timeout) while extending the lease, store the prompt and raw response,
   validate every field.
4. **Commit**: one transaction locks the document row, flips the version to `extracted` only if it's still
   `extracting` with this run's token, inserts the values (`ON CONFLICT DO NOTHING` on (version, field)), copies the
   reviews of unchanged values, and moves `current_version_id`. A stale or superseded run writes nothing.
5. **Failure** of any kind marks the version `failed` with its error (also fenced). Retry puts it back to `queued`.
6. **Reconciler** (worker boot + every 30 s): expired leases go back to `queued`, or to `failed` after 3 attempts, and
   every `queued` version is re-added to the queue. Same jobId, so re-adding is a no-op.

So when one side fails: a Redis flush or restart loses only messages, which the reconciler rebuilds from Postgres; a
killed worker leaves a lease that expires and is retried; Postgres being down means no claim succeeds and nothing is
half-written. Two workers, a retry race or a duplicate message can't produce two sets of values: the conditional claim,
the fencing check and the unique index each stop it.

## Decisions the brief left open

| Question | Choice | Why |
| --- | --- | --- |
| Correction replaces or annotates? | Annotates: a review row beside the value | Keeps model vs person apart; makes carry-over and history simple |
| What "unchanged" means | Same typed value **and** (same quote after whitespace normalisation **or** the old quote still appears in the new text) | v2 adds lines, so offsets all move; diffing whole text flags everything. Typed: `5,230.29` = `5230.29`, but no fuzzy matching (`$5,230.28` ≠ `$5,230.29`) |
| New version while the old one extracts | Supersede: accept at once, mark the old version superseded, extract only the newest | Rejecting breaks "uploads are instant"; queueing extracts something nobody reviews. The old run's commit fails the fencing check |
| Store parsed text or re-parse? | Store once per version | Evidence spans must stay valid for version N after N+1 exists, whatever the parser does later |
| Poll, stream or refresh? | Poll every 2 s, only while something visible is queued/extracting | Extraction takes seconds; polling stops when idle and needs no extra infra |
| Evidence check | Quote must appear verbatim (NFKC + whitespace-normalised) in that version's text **and** contain the value | The second check catches real quotes with the wrong number (4.9% vs 4.2%, subtotal vs total) |
| LLM | Gemini `gemini-3.5-flash-lite`, temperature 0, JSON Schema output, every field required | `gemini-3.8-flash` kept answering 503 "high demand"; Flash-Lite is Google's pick for extraction |
| Retry and attempts | Retry never resets `attempts` | It's the fencing token; a reset would let a stale run's token match the new run's |
| Health | `/health` is liveness, `/health/ready` checks Postgres + Redis (503 when either is down); compose uses `ready` | A stack that reports healthy while every request fails hides the outage |
| Database down | 503 `service_unavailable`, not 500 | The UI can say "the server is having trouble" and the client knows retrying is sensible |
| Unreadable PDFs | `no_text`, `unreadable_pdf`, `encrypted_pdf` are their own failure codes; the UI suggests a new version and keeps Retry secondary | Retrying the same bytes gives the same result |
| Malformed ids | 404 (`document_not_found` / `value_not_found`), checked by the params schema before any SQL | An id that can't exist is "not found"; a NUL byte or non-uuid used to reach Postgres and come back as 500 |
| `term_months` and other `number` fields | Whole numbers above zero only | They are counts; `24.5` or `0` months is a typo, not a value |
| Negative amounts | Rejected | Every document type here is a bill, a lease or a report; credit notes would be a new document type |

## What I cut, and what's next

- **Auth**: none. Every write takes an actor id already, so adding users is wiring, not a refactor.
- **Not deployed yet.** The plan (HLD) is api + worker + Redis on Railway, web on Vercel, Postgres on Supabase.
- **Hard-kill recovery waits for the lease** (up to 120 s + 30 s) before a version is retried; it's visible as
  `extracting` meanwhile. With a single worker, boot could requeue its own leftovers at once.
- **No second LLM pass for gaps** (e.g. re-asking only the paraphrased fields once). It would help with
  `EVIDENCE_NOT_FOUND`; the prompt now spells out "copy character for character", which fixed the one case seen.
- **No undo for a review**: correcting again is the way back (reviews are append-only).
- **Upload dedupe**: sha256 is stored but an identical re-upload still creates a version.
- Playwright's live specs leave their uploads in the dev database (there's no delete endpoint).
- **Duplicate reviews**: the UI ignores a second click while a review is saving, but the API has no idempotency key,
  so two identical concurrent `POST /values/:id/review` calls write two rows. Harmless (append-only, the latest wins);
  an `Idempotency-Key` header is the fix if a client ever retries on its own.
- **Image size**: api/worker images are ~700 MB. The apps are bundled (~94 kB each), but pnpm auto-installs
  `@prisma/client`'s optional peer, the Prisma CLI (with Studio and an embedded Postgres), into the production install.
  Next step: exclude it there, which should bring both under 300 MB.

## At 10,000 documents

- **Throughput**: run more workers (claims are already safe to race) and add BullMQ's rate limiter to stay inside
  Gemini quotas; track cost from the stored token counts.
- **Storage**: PDFs move out of Postgres (`bytea` is fine for one-page samples) to object storage keyed by sha256.
- **Reads**: paginate and filter the list; keep per-version progress as counters updated in the review/commit
  transactions instead of counting rows on every request; polling becomes server-sent events.
- **Queue**: an outbox table written in the upload transaction instead of "enqueue after commit + sweep".
- **Carry-over**: anchor each field on its label line, which also covers the known gap of an old quote that still exists
  but now means something else.
- **Quality**: an evaluation set of documents with expected values, run on every prompt or model change, plus page
  offsets for multi-page highlighting.
