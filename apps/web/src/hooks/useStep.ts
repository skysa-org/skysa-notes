import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';

interface Ran<S> {
	readonly subject: S | undefined;
	readonly keys: readonly unknown[] | undefined;
	readonly undo: (() => void) | undefined;
	readonly beforePaint: boolean;
}

const NOTHING_RAN: Ran<never> = {
	subject: undefined,
	keys: undefined,
	undo: undefined,
	beforePaint: false,
};

const sameKeys = (was: readonly unknown[] | undefined, now: readonly unknown[]): boolean =>
	was?.length === now.length && was.every((key, at) => Object.is(key, now[at]));

const stopIn = <S>(ran: RefObject<Ran<S>>, beforePaint: boolean): void => {
	if (ran.current.beforePaint !== beforePaint) return;
	const { undo } = ran.current;
	ran.current = NOTHING_RAN;
	undo?.();
};

/** Runs `work` on what `find` gives after a draw in which it or a key changed (every draw without keys), undone before the next run and on unmount. */
export const useStep = <S>(
	find: () => S | null | undefined,
	work: (subject: S) => void | (() => void),
	keys: readonly unknown[] | undefined,
	beforePaint: boolean
): void => {
	const ran = useRef<Ran<S>>(NOTHING_RAN);
	const stepIn = (phase: boolean) => {
		if (phase !== beforePaint) return;
		const subject = find() ?? undefined;
		const was = ran.current;
		const same =
			keys !== undefined && Object.is(subject, was.subject) && sameKeys(was.keys, keys);
		if (same) return;
		ran.current = { subject, keys, undo: undefined, beforePaint };
		was.undo?.();
		if (subject === undefined) return;
		const undo = work(subject);
		ran.current = {
			subject,
			keys,
			undo: typeof undo === 'function' ? undo : undefined,
			beforePaint,
		};
	};
	useLayoutEffect(() => {
		stepIn(true);
	});
	useEffect(() => {
		stepIn(false);
	});
	useLayoutEffect(
		() => () => {
			stopIn(ran, true);
		},
		[]
	);
	useEffect(
		() => () => {
			stopIn(ran, false);
		},
		[]
	);
};
