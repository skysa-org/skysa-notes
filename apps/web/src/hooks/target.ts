import type { RefObject } from 'react';

/** Something to act on, given as itself or as a ref read when it is needed. */
export type Held<T> = T | null | undefined | RefObject<T | null>;

/** What `held` names now: a ref's `current`, or the thing itself. */
export const resolveHeld = <T extends object>(held: Held<T>): T | null | undefined =>
	held !== null && held !== undefined && 'current' in held && !(held instanceof EventTarget)
		? held.current
		: (held as T | null | undefined);
