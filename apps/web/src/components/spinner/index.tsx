import { Icon, type IconSize } from "@/components/icon";
import styles from "./styles.module.css";

interface SpinnerProps {
    size?: IconSize;
    label?: string;
}

export function Spinner({ size = "sm", label }: SpinnerProps) {
    return (
        <span className={styles.spinner} role={label ? "status" : undefined}>
            <Icon name="spinner" size={size} className={styles.icon} />
            {label ? <span className="visually-hidden">{label}</span> : null}
        </span>
    );
}
