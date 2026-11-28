/** The slice of a logger core needs. pino's Logger satisfies it; core never imports pino. */
export interface Logger {
    info(obj: object, msg?: string): void;
    warn(obj: object, msg?: string): void;
    error(obj: object, msg?: string): void;
}
