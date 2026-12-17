import { useEffect, useLayoutEffect, useRef } from 'react';

interface FocusOnOptions {
	readonly select?: boolean;
	readonly preventScroll?: boolean;
	readonly beforePaint?: boolean;
}

const selectable = (element: HTMLElement): element is HTMLInputElement | HTMLTextAreaElement =>
	element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;

/** Focuses what `target` returns after mount and after each draw in which `when` changed, handing it the `when` before. */
export const useFocusOn = <T>(
	when: T,
	target: (was: T | undefined) => HTMLElement | null | undefined,
	{ select = false, preventScroll, beforePaint = false }: FocusOnOptions = {}
): void => {
	const seen = useRef<readonly [T] | undefined>(undefined);
	const focusIn = (phase: boolean) => {
		if (phase !== beforePaint) return;
		const before = seen.current;
		if (before !== undefined && Object.is(before[0], when)) return;
		seen.current = [when];
		const element = target(before?.[0]);
		if (element === null || element === undefined) return;
		element.focus({ preventScroll });
		if (select && selectable(element)) element.select();
	};
	useLayoutEffect(() => {
		focusIn(true);
	});
	useEffect(() => {
		focusIn(false);
	});
	useEffect(
		() => () => {
			seen.current = undefined;
		},
		[]
	);
};
