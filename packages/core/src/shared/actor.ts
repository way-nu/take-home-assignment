import { SYSTEM_USER_ID } from "@app/contracts";

export { SYSTEM_USER_ID };

/** Who is doing something. Every write takes one, so adding auth later is wiring, not a refactor. */
export interface Actor {
    id: string;
}

export const SYSTEM_ACTOR: Actor = { id: SYSTEM_USER_ID };
