import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import styles from "./styles.module.css";

export type ButtonVariant = "primary" | "secondary" | "confirm" | "ghost" | "attention";
export type ButtonSize = "sm" | "md" | "lg";

interface StyleProps {
    variant?: ButtonVariant;
    size?: ButtonSize;
}

const classes = ({ variant = "secondary", size = "md" }: StyleProps, extra?: string): string =>
    [styles.button, styles[variant], styles[size], extra].filter(Boolean).join(" ");

export function Button({
    variant,
    size,
    className,
    type = "button",
    ...props
}: StyleProps & ButtonHTMLAttributes<HTMLButtonElement>) {
    return <button type={type} className={classes({ variant, size }, className)} {...props} />;
}

export function ButtonLink({ variant, size, className, ...props }: StyleProps & ComponentProps<typeof Link>) {
    return <Link className={classes({ variant, size }, className)} {...props} />;
}
