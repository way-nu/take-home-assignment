import { vi } from "vitest";

/** A file the mock accepts as a PDF: it only checks the `%PDF-` magic bytes and the size. */
export function pdfFile(name: string): File {
    return new File(["%PDF-1.4\n% fixture stand-in"], name, { type: "application/pdf" });
}

/** Freeze Date (not timers) so tests can move the mock's extraction clock forward. */
export function useMockClock(): (ms: number) => void {
    vi.useFakeTimers({ toFake: ["Date"] });
    return (ms) => vi.setSystemTime(Date.now() + ms);
}
