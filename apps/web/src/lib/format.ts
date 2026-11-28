import type { FieldType, FieldValue } from "@app/contracts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CURRENCY_SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" };

/** "6126.45" -> "6,126.45" without going through a float. */
export function groupThousands(decimal: string): string {
    const [integer = "", fraction] = decimal.split(".");
    const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

/** "2025-11-13" -> "13 Nov 2025". Parsed by hand so the user's time zone can't shift the day. */
export function formatDate(isoDate: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
    if (!match || !month) return isoDate;
    return `${Number(match[3])} ${month} ${match[1]}`;
}

export interface FormattedValue {
    text: string;
    /** Shown smaller beside the value, e.g. the currency code. */
    unit: string | null;
}

export function formatValue(type: FieldType, value: FieldValue | null): FormattedValue | null {
    if (value === null) return null;
    if (typeof value === "object") {
        const symbol = CURRENCY_SYMBOLS[value.currency] ?? "";
        return { text: `${symbol}${groupThousands(value.amount)}`, unit: value.currency };
    }
    if (type === "date" && typeof value === "string") return { text: formatDate(value), unit: null };
    if (type === "percent") return { text: `${value}%`, unit: null };
    if (type === "number" && typeof value === "number") return { text: groupThousands(String(value)), unit: null };
    return { text: String(value), unit: null };
}

/** One line, for previews and summaries: "$6,126.45 USD", "13 Nov 2025". */
export function formatValueInline(type: FieldType, value: FieldValue | null): string {
    const formatted = formatValue(type, value);
    if (!formatted) return "No value";
    return formatted.unit ? `${formatted.text} ${formatted.unit}` : formatted.text;
}

/** How a normalised value is stored, for the correction preview: "1985.00 USD", "2025-11-13". */
export function formatStored(value: FieldValue): string {
    return typeof value === "object" ? `${value.amount} ${value.currency}` : String(value);
}

export function formatTimeAgo(isoDateTime: string, now: number = Date.now()): string {
    const seconds = Math.max(0, Math.round((now - Date.parse(isoDateTime)) / 1000));
    if (seconds < 45) return "just now";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    return days === 1 ? "yesterday" : `${days} days ago`;
}

export function formatClock(isoDateTime: string): string {
    return new Date(isoDateTime).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/** "20:16" today, "27 Nov 20:16" another day (the year too when it isn't this year). */
export function formatWhen(isoDateTime: string, now: number = Date.now()): string {
    const date = new Date(isoDateTime);
    const today = new Date(now);
    const clock = formatClock(isoDateTime);
    if (date.toDateString() === today.toDateString()) return clock;
    const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
    const year = date.getFullYear() === today.getFullYear() ? "" : ` ${date.getFullYear()}`;
    return `${day}${year} ${clock}`;
}

export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function plural(count: number, one: string, many: string = `${one}s`): string {
    return `${count} ${count === 1 ? one : many}`;
}
