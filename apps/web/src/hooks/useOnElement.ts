import { type Held, resolveHeld } from './target.js';
import { useStep } from './useStep.js';

/** Runs DOM work on an element after a draw in which it or a key changed (every draw without keys), cleaned up before the next run and on unmount. */
export const useOnElement = <E extends Element>(
	element: Held<E>,
	work: (element: E) => void | (() => void),
	{ keys, beforePaint = false }: { keys?: readonly unknown[]; beforePaint?: boolean } = {}
): void => {
	useStep(() => resolveHeld(element), work, keys, beforePaint);
};
