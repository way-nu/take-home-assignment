"use client";

import * as RadixDialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import styles from "./styles.module.css";

interface DialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    children: ReactNode;
    testId?: string;
}

/** Radix handles focus trap, Escape and aria; this only styles it. */
export function Dialog({ open, onOpenChange, title, description, children, testId }: DialogProps) {
    return (
        <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
            <RadixDialog.Portal>
                <RadixDialog.Overlay className={styles.overlay} />
                <RadixDialog.Content className={styles.content} data-testid={testId}>
                    <div className={styles.header}>
                        <div>
                            <RadixDialog.Title className={styles.title}>{title}</RadixDialog.Title>
                            <RadixDialog.Description className={styles.description}>
                                {description}
                            </RadixDialog.Description>
                        </div>
                        <RadixDialog.Close className={styles.close} aria-label="Close" data-testid={`${testId}-close`}>
                            <Icon name="close" size="lg" />
                        </RadixDialog.Close>
                    </div>
                    {children}
                </RadixDialog.Content>
            </RadixDialog.Portal>
        </RadixDialog.Root>
    );
}
