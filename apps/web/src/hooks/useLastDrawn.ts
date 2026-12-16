import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';

/**
 * A ref that holds the last `value` drawn, for a callback or a value read
 * later — in an editor's handler, a timer, an effect that must not re-run on
 * it — without being stale (#457). Written after the draw, in a passive
 * effect, so every cleanup of the commit that replaces a value still reads the
 * value being left: autosave's flush on leave writes the outgoing note under
 * the outgoing note's key. Never replace it with `@skysa/client`'s
 * `useLatest`, which is written at insertion time, so a cleanup would read the
 * value being entered.
 *
 * Read `.current` where it is used, never once at render: what a render reads
 * is the value before it.
 */
export const useLastDrawn = <T>(value: T): Readonly<RefObject<T>> => {
	const latest = useRef(value);
	useEffect(() => {
		latest.current = value;
	}, [value]);
	return latest;
};

/** A ref holding the last value rendered, written before paint on every commit, so no handler sees the render before. */
export const useLatestBeforePaint = <T>(value: T): Readonly<RefObject<T>> => {
	const latest = useRef(value);
	useLayoutEffect(() => {
		latest.current = value;
	});
	return latest;
};
