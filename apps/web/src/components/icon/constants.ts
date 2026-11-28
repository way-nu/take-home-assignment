/** Icons available in src/assets/icons (one .svg per name). Add the file, then add its name here and in styles. */
export const ICON_NAMES = [
    "alert",
    "check",
    "chevron-down",
    "chevron-left",
    "chevron-right",
    "clock",
    "close",
    "document",
    "document-check",
    "plus",
    "spinner",
    "wifi-off",
] as const;

export type IconName = (typeof ICON_NAMES)[number];

export const ICON_SIZES = ["sm", "md", "lg", "xl", "2xl"] as const;

export type IconSize = (typeof ICON_SIZES)[number];
