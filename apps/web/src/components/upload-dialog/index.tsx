"use client";

import { DOC_TYPE_LABELS, DOC_TYPES, type DocType, type ErrorCode } from "@app/contracts";
import { Alert } from "@/components/alert";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { FilePicker } from "@/components/file-picker";
import { COPY } from "./constants";
import { fieldCount, uploadErrorText, useUploadForm } from "./hooks";
import styles from "./styles.module.css";

interface UploadDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Set for a new version: the type is the document's and isn't asked for. */
    fixedType?: DocType;
    pending: boolean;
    errorCode: ErrorCode | null;
    onSubmit: (input: { type: DocType; file: File }) => void;
}

export function UploadDialog({ open, onOpenChange, fixedType, pending, errorCode, onSubmit }: UploadDialogProps) {
    const form = useUploadForm(fixedType, pending);
    const error = uploadErrorText(form.clientError ?? errorCode);
    const isVersion = fixedType !== undefined;

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) form.reset();
                onOpenChange(next);
            }}
            title={isVersion ? COPY.versionTitle : COPY.newTitle}
            description={isVersion ? COPY.versionDescription : COPY.newDescription}
            testId="upload-dialog"
        >
            <form
                className={styles.form}
                onSubmit={(event) => {
                    event.preventDefault();
                    // Enter in the form submits even while the button is disabled.
                    if (form.canSubmit && form.type && form.file) onSubmit({ type: form.type, file: form.file });
                }}
            >
                {isVersion ? null : (
                    <fieldset className={styles.fieldset}>
                        <legend className={styles.legend}>{COPY.typeLegend}</legend>
                        <div className={styles.types}>
                            {DOC_TYPES.map((type) => (
                                <label
                                    key={type}
                                    className={`${styles.type} ${form.type === type ? styles.selected : ""}`}
                                    data-testid={`upload-dialog-type-${type}`}
                                >
                                    <span className={styles.typeName}>
                                        <input
                                            type="radio"
                                            name="type"
                                            value={type}
                                            checked={form.type === type}
                                            onChange={() => form.setType(type)}
                                        />
                                        {DOC_TYPE_LABELS[type]}
                                    </span>
                                    <span className={styles.typeMeta}>{fieldCount(type)} fields</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                )}
                <div>
                    <span className={styles.legend}>{COPY.fileLabel}</span>
                    <FilePicker id="upload-file" file={form.file} onChange={form.setFile} testId="upload-dialog" />
                    <p className={styles.hint}>{COPY.hint}</p>
                </div>
                {error ? (
                    <Alert tone="error" title={error.title} testId="upload-dialog-error">
                        {error.body}
                    </Alert>
                ) : null}
                <div className={styles.actions}>
                    <Button size="lg" onClick={() => onOpenChange(false)} data-testid="upload-dialog-cancel">
                        {COPY.cancel}
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        disabled={!form.canSubmit}
                        data-testid="upload-dialog-submit"
                    >
                        {pending ? COPY.submitting : COPY.submit}
                    </Button>
                </div>
            </form>
        </Dialog>
    );
}
