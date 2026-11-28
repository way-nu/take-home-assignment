"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import { useCollapsible } from "./hooks";
import styles from "./styles.module.css";

interface ValueSectionProps {
    title: string;
    count: number;
    testId: string;
    /** Carried-over and reviewed sections fold away; pending ones and gaps never do. */
    collapsible?: boolean;
    children: ReactNode;
}

export function ValueSection({ title, count, testId, collapsible = false, children }: ValueSectionProps) {
    const { open, toggle } = useCollapsible();
    if (count === 0) return null;
    const heading = `${title} · ${count}`;
    return (
        <section className={styles.section} data-testid={testId}>
            {collapsible ? (
                <h2 className={styles.heading}>
                    <button
                        type="button"
                        className={styles.toggle}
                        onClick={toggle}
                        aria-expanded={open}
                        data-testid={`${testId}-toggle`}
                    >
                        <Icon name={open ? "chevron-down" : "chevron-right"} size="sm" />
                        {heading}
                    </button>
                </h2>
            ) : (
                <h2 className={styles.heading}>{heading}</h2>
            )}
            {open ? children : null}
        </section>
    );
}
