import type { IconName, IconSize } from "./constants";
import styles from "./styles.module.css";

export type { IconName, IconSize } from "./constants";

interface IconProps {
    name: IconName;
    /** sm 14 · md 16 · lg 18 · xl 20 · 2xl 22 px (tokens --icon-*). */
    size?: IconSize;
    className?: string;
}

/**
 * Renders src/assets/icons/<name>.svg as a CSS mask filled with currentColor, so icons take the text colour of
 * wherever they sit. Decorative only: pair with visible text or an aria-label on the parent.
 */
export function Icon({ name, size = "md", className }: IconProps) {
    return (
        <span
            aria-hidden="true"
            data-icon={name}
            className={[styles.icon, styles[name], styles[`size-${size}`], className].filter(Boolean).join(" ")}
        />
    );
}
