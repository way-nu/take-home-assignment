"use client";

import type { ValueView } from "@app/contracts";
import { Button } from "@/components/button";
import { rowStateOf, type DocumentDetailState } from "@/modules/document-detail/hooks";
import { COPY } from "./constants";
import { useCorrectForm } from "./hooks";
import styles from "./styles.module.css";

export function CorrectForm({ value, detail }: { value: ValueView; detail: DocumentDetailState }) {
    const form = useCorrectForm(value, detail.draftFor(value.field), (raw, note) =>
        detail.keepDraft(value.field, raw, note),
    );
    const row = rowStateOf(value, detail);
    const valueId = `correct-value-${value.id}`;
    const noteId = `correct-note-${value.id}`;

    return (
        <form
            className={styles.form}
            data-testid="document-detail-correct-form"
            onSubmit={(event) => {
                event.preventDefault();
                if (form.canSubmit) detail.correct(value, form.raw, form.note);
            }}
        >
            <div className={styles.fields}>
                <div>
                    <label htmlFor={valueId} className={styles.label}>
                        {value.value === null ? COPY.gapValueLabel : COPY.valueLabel}
                    </label>
                    <input
                        id={valueId}
                        className={`${styles.input} ${styles.valueInput}`}
                        value={form.raw}
                        onChange={(event) => form.setRaw(event.target.value)}
                        maxLength={form.maxLength}
                        autoFocus
                        autoComplete="off"
                        aria-describedby={`${valueId}-hint`}
                        data-testid="document-detail-correct-value"
                    />
                    <div
                        id={`${valueId}-hint`}
                        className={`${styles.hint} ${form.preview.valid ? "" : styles.hintMuted}`}
                        data-testid="document-detail-correct-preview"
                    >
                        {form.preview.text}
                    </div>
                </div>
                <div>
                    <label htmlFor={noteId} className={styles.label}>
                        {COPY.noteLabel} <span className={styles.optional}>{COPY.optional}</span>
                    </label>
                    <input
                        id={noteId}
                        className={styles.input}
                        value={form.note}
                        onChange={(event) => form.setNote(event.target.value)}
                        maxLength={form.noteMaxLength}
                        autoComplete="off"
                        data-testid="document-detail-correct-note"
                    />
                </div>
            </div>
            <p className={styles.explainer}>{COPY.explainer}</p>
            <div className={styles.actions}>
                <Button onClick={detail.cancelCorrect} data-testid="document-detail-correct-cancel">
                    {COPY.cancel}
                </Button>
                <Button
                    type="submit"
                    variant="confirm"
                    disabled={!form.canSubmit || row.saving}
                    data-testid="document-detail-correct-save"
                >
                    {row.saving ? COPY.saving : COPY.save}
                </Button>
            </div>
        </form>
    );
}
