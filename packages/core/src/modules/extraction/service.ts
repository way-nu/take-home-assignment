import { randomUUID } from "node:crypto";
import { FIELD_DEFS, FieldValueSchema } from "@app/contracts";
import type { Db, Prisma } from "@app/db";
import { type Actor, SYSTEM_ACTOR } from "../../shared/actor";
import type { Logger } from "../../shared/logger";
import { MAX_ERROR_LENGTH, MIN_TEXT_LENGTH } from "./constants";
import { classifyChange } from "./diff";
import { ExtractionFailure } from "./errors";
import type { LlmClient, LlmResponse, PdfParser } from "./ports";
import { buildPrompt } from "./prompt";
import { type CarriedReview, type Claim, extractionRepository as repo, type NewValue } from "./repository";
import { validateExtraction, type ValidatedValue } from "./validate";

export interface ExtractionServiceDeps {
    db: Db;
    llm: LlmClient;
    pdf: PdfParser;
    logger: Logger;
    leaseSeconds: number;
    maxAttempts: number;
    actor?: Actor;
}

export type ProcessOutcome =
    | "extracted"
    | "failed"
    /** Not claimable: already taken, already done, or superseded before it started. */
    | "skipped"
    /** Finished, but the fencing check said a newer upload or a newer run owns the version now. */
    | "discarded";

export interface ReconcileResult {
    requeued: number;
    gaveUp: number;
    /** Every queued version id; the caller re-adds them to the queue (same jobId, so no duplicates). */
    queued: string[];
}

export interface ExtractionService {
    /** Runs one version end to end. Never throws: a failure is a state on the version, not an exception. */
    process(versionId: string): Promise<ProcessOutcome>;
    /** Expired leases back to queued (or failed after maxAttempts), then the list of everything queued. */
    reconcile(): Promise<ReconcileResult>;
}

function errorText(error: unknown): string {
    const text =
        error instanceof ExtractionFailure
            ? `${error.code}: ${error.message}`
            : `internal_error: ${error instanceof Error ? error.message : String(error)}`;
    return text.slice(0, MAX_ERROR_LENGTH);
}

/** The raw response as stored on the attempt: parsed JSON when it is JSON, else the text as is. */
function rawResponseJson(response: LlmResponse): Prisma.InputJsonValue {
    try {
        return JSON.parse(response.text) as Prisma.InputJsonValue;
    } catch {
        return { text: response.text };
    }
}

export function createExtractionService(deps: ExtractionServiceDeps): ExtractionService {
    const { db, llm, pdf, logger, leaseSeconds, maxAttempts } = deps;
    const actorId = (deps.actor ?? SYSTEM_ACTOR).id;

    async function textFor(versionId: string, claim: Claim): Promise<string> {
        if (claim.parsedText !== null) return claim.parsedText;
        const text = await pdf.extractText(await repo.loadPdf(db, versionId));
        if (text.trim().length < MIN_TEXT_LENGTH) {
            throw new ExtractionFailure("no_text", "No extractable text (scanned PDF?)");
        }
        await repo.saveParsedText(db, versionId, claim.attempts, text, actorId);
        return text;
    }

    /** Keeps the lease alive while waiting on the LLM, so the reconciler doesn't hand the version to someone else. */
    function heartbeat(versionId: string, token: number): () => void {
        const timer = setInterval(
            () => {
                repo.extendLease(db, versionId, token, leaseSeconds).catch((err: unknown) =>
                    logger.warn({ err, versionId }, "lease extension failed"),
                );
            },
            Math.max(1000, (leaseSeconds * 1000) / 3),
        );
        timer.unref();
        return () => clearInterval(timer);
    }

    /** One transaction behind the fencing check: values, carried-over reviews and the current version move together. */
    async function commit(claim: Claim, versionId: string, values: ValidatedValue[], text: string, attemptId: string) {
        return db.$transaction(async (tx) => {
            await repo.lockDocument(tx, claim.documentId);
            if (!(await repo.markExtracted(tx, versionId, claim.attempts, actorId))) return false;

            const baseline = await repo.findBaseline(tx, claim.documentId, claim.version);
            const previous = baseline ? await repo.findValuesWithLatestReview(tx, baseline.id) : [];
            const previousByField = new Map(previous.map((p) => [p.field, p]));

            const rows: NewValue[] = [];
            const carried: CarriedReview[] = [];
            for (const value of values) {
                const before = previousByField.get(value.field);
                const changeStatus = classifyChange(
                    before
                        ? { value: FieldValueSchema.nullable().parse(before.value), evidence: before.evidence }
                        : undefined,
                    value,
                    text,
                );
                const id = randomUUID();
                rows.push({
                    id,
                    versionId,
                    field: value.field,
                    fieldType: value.type,
                    value: value.value,
                    evidence: value.evidence,
                    evidenceStart: value.evidenceSpan?.[0] ?? null,
                    evidenceEnd: value.evidenceSpan?.[1] ?? null,
                    gapCode: value.gap?.code ?? null,
                    gapReason: value.gap?.reason ?? null,
                    changeStatus,
                    previousValueId: changeStatus === "changed" ? (before?.id ?? null) : null,
                    actorId,
                });
                // Unchanged and reviewed before: the latest review (approval or correction) comes along.
                const review = before?.reviews[0];
                if (changeStatus === "unchanged" && review) {
                    carried.push({
                        valueId: id,
                        action: review.action,
                        correctedValue: review.correctedValue,
                        note: review.note,
                        carriedFromReviewId: review.id,
                        actorId,
                    });
                }
            }
            await repo.insertValues(tx, rows);
            await repo.insertReviews(tx, carried);
            await repo.setCurrentVersion(tx, claim.documentId, versionId, actorId);
            await repo.updateAttempt(tx, attemptId, { outcome: "succeeded", finishedAt: new Date() });
            return true;
        });
    }

    async function run(versionId: string, claim: Claim): Promise<ProcessOutcome> {
        const attemptId = await repo.createAttempt(db, {
            versionId,
            attempt: claim.attempts,
            model: llm.model,
            actorId,
        });
        const stopHeartbeat = heartbeat(versionId, claim.attempts);
        try {
            const text = await textFor(versionId, claim);
            const fields = FIELD_DEFS[claim.type];
            const request = buildPrompt(claim.type, fields, text);
            await repo.updateAttempt(db, attemptId, { prompt: { model: llm.model, ...request } });

            const response = await llm.generate(request);
            // Stored before anything is validated, so a bad answer can always be inspected.
            await repo.updateAttempt(db, attemptId, {
                rawResponse: rawResponseJson(response),
                inputTokens: response.inputTokens,
                outputTokens: response.outputTokens,
            });

            const values = validateExtraction(response.text, fields, text);
            if (await commit(claim, versionId, values, text, attemptId)) {
                logger.info(
                    { versionId, attempt: claim.attempts, gaps: values.filter((v) => v.gap).length },
                    "version extracted",
                );
                return "extracted";
            }
            const status = await repo.currentStatus(db, versionId);
            const outcome = status === "superseded" ? "discarded_superseded" : "discarded_stale";
            await repo.updateAttempt(db, attemptId, { outcome, finishedAt: new Date() });
            logger.info({ versionId, attempt: claim.attempts, outcome }, "result discarded by the fencing check");
            return "discarded";
        } catch (err) {
            const error = errorText(err);
            const marked = await repo.markFailed(db, versionId, claim.attempts, error, actorId);
            await repo.updateAttempt(db, attemptId, { outcome: "failed", error, finishedAt: new Date() });
            logger.warn({ err, versionId, attempt: claim.attempts, marked }, "extraction failed");
            return marked ? "failed" : "discarded";
        } finally {
            stopHeartbeat();
        }
    }

    return {
        async process(versionId) {
            try {
                const claim = await repo.claim(db, versionId, leaseSeconds, actorId);
                if (!claim) return "skipped";
                return await run(versionId, claim);
            } catch (err) {
                // Database down mid-run: the lease expires and the reconciler requeues the version.
                logger.error({ err, versionId }, "extraction run crashed; the lease will expire and it'll be retried");
                return "failed";
            }
        },

        async reconcile() {
            const expired = await repo.expireLeases(db, maxAttempts, actorId);
            const queued = await repo.listQueued(db);
            return {
                requeued: expired.filter((e) => e.status === "queued").length,
                gaveUp: expired.filter((e) => e.status === "failed").length,
                queued,
            };
        },
    };
}
