import type { FieldType } from "./enums";
import type { FieldValue, MoneyValue } from "./values";

/**
 * Per-type normalisers, shared by LLM output validation (server) and reviewer corrections (server + UI preview).
 * Pure: no IO, no Date.now(), no locale.
 */

export type NormaliseResult = { ok: true; value: FieldValue } | { ok: false; reason: string };

export interface NormaliseOptions {
    /** Currency to use when the input has none (e.g. the extracted value's currency for a correction). */
    defaultCurrency?: string;
}

const MONTHS: Record<string, number> = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
};

const CURRENCY_SYMBOLS: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP" };

/** NFKC + collapse every whitespace run to one space + trim. Used for every evidence comparison. */
export function normaliseWhitespace(text: string): string {
    return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

function fail(reason: string): NormaliseResult {
    return { ok: false, reason };
}

function isoDate(year: number, month: number, day: number): string | null {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function monthNumber(name: string): number | undefined {
    return MONTHS[name.slice(0, 3).toLowerCase()];
}

/** ISO `2025-03-01`, `March 1, 2025`, `Mar 1 2025`, `1 Mar 2025`, `1 March, 2025` -> `2025-03-01`. */
export function normaliseDate(raw: string): NormaliseResult {
    const text = normaliseWhitespace(raw);
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const monthFirst = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/.exec(text);
    const dayFirst = /^(\d{1,2}) ([A-Za-z]{3,9})\.?,? (\d{4})$/.exec(text);

    let parts: [number, number | undefined, number] | null = null;
    if (iso) parts = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    else if (monthFirst) parts = [Number(monthFirst[3]), monthNumber(monthFirst[1] ?? ""), Number(monthFirst[2])];
    else if (dayFirst) parts = [Number(dayFirst[3]), monthNumber(dayFirst[2] ?? ""), Number(dayFirst[1])];

    if (!parts || parts[1] === undefined) return fail("not a date");
    const value = isoDate(parts[0], parts[1], parts[2]);
    return value ? { ok: true, value } : fail("not a real calendar date");
}

/** Digits with optional thousands separators and decimals -> canonical decimal string, or null. */
function decimalString(raw: string): string | null {
    const match = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(raw);
    if (!match) return null;
    const integer = (match[1] ?? "").replace(/,/g, "").replace(/^0+(?=\d)/, "");
    const fraction = match[2] ?? "";
    return fraction ? `${integer}.${fraction}` : integer;
}

/** `5230.29`, `$5,230.29`, `5,230.29 USD` -> `{ amount: "5230.29", currency: "USD" }`. */
export function normaliseMoney(raw: string, options: NormaliseOptions = {}): NormaliseResult {
    let text = normaliseWhitespace(raw);
    let currency: string | undefined;

    const code = /\b([A-Z]{3})\b/.exec(text);
    if (code) {
        currency = code[1];
        text = text.replace(code[0], "");
    }
    for (const [symbol, symbolCurrency] of Object.entries(CURRENCY_SYMBOLS)) {
        if (text.includes(symbol)) {
            currency ??= symbolCurrency;
            text = text.replace(symbol, "");
        }
    }
    currency ??= options.defaultCurrency;

    const amount = decimalString(text.trim());
    if (amount === null) return fail("not an amount");
    const [integer, fraction = ""] = amount.split(".");
    if (fraction.length > 2) return fail("more than two decimal places");
    if (!currency) return fail("no currency");

    const value: MoneyValue = { amount: `${integer}.${fraction.padEnd(2, "0")}`, currency };
    return { ok: true, value };
}

/** `4.2`, `4.2%`, `4.20 %` -> `"4.2"`. */
export function normalisePercent(raw: string): NormaliseResult {
    const text = normaliseWhitespace(raw).replace(/\s*%$/, "");
    const value = decimalString(text);
    if (value === null) return fail("not a percentage");
    return { ok: true, value: value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value };
}

/**
 * `24`, `1,200`, `twenty-four (24)` -> `24`. Number fields are counts (`term_months`), so only whole numbers
 * above zero pass: `24.5` and `0` are rejected.
 */
export function normaliseNumber(raw: string): NormaliseResult {
    const text = normaliseWhitespace(raw);
    const inParens = /\((\d[\d,]*(?:\.\d+)?)\)/.exec(text);
    const value = decimalString(inParens?.[1] ?? text);
    if (value === null) return fail("not a number");
    const count = Number(value);
    if (!Number.isInteger(count) || count <= 0) return fail("not a whole number above zero");
    return { ok: true, value: count };
}

export function normaliseString(raw: string): NormaliseResult {
    const value = normaliseWhitespace(raw);
    return value ? { ok: true, value } : fail("empty");
}

export function normaliseValue(type: FieldType, raw: string, options: NormaliseOptions = {}): NormaliseResult {
    switch (type) {
        case "date":
            return normaliseDate(raw);
        case "money":
            return normaliseMoney(raw, options);
        case "percent":
            return normalisePercent(raw);
        case "number":
            return normaliseNumber(raw);
        case "string":
            return normaliseString(raw);
    }
}

/** Typed equality: money compares amount + currency, strings compare after whitespace normalisation. */
export function sameValue(a: FieldValue | null, b: FieldValue | null): boolean {
    if (a === null || b === null) return a === b;
    if (typeof a === "object" && typeof b === "object") return a.amount === b.amount && a.currency === b.currency;
    if (typeof a === "string" && typeof b === "string") return normaliseWhitespace(a) === normaliseWhitespace(b);
    return a === b;
}
