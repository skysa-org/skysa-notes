import { type RefObject, useEffect, useLayoutEffect } from 'react';

import { useLatestBeforePaint } from './useLastDrawn.js';

/** Lets go of a hold taken outside React. */
export type Release = () => void;

const forwardTo = <L extends (...args: never[]) => unknown>(latest: Readonly<RefObject<L>>): L =>
	((...args: Parameters<L>) =>
		Reflect.apply(latest.current, undefined, args) as ReturnType<L>) as L;

/** Takes `hold` after the draw and releases it when `hold` changes identity or the component goes. */
export const useHeld = (
	hold: (() => Release) | undefined,
	{ beforePaint = false }: { beforePaint?: boolean } = {}
): void => {
	useLayoutEffect(() => (beforePaint ? hold?.() : undefined), [hold, beforePaint]);
	useEffect(() => (beforePaint ? undefined : hold?.()), [hold, beforePaint]);
};

/** Subscribes with `subscribe` while it is the same function, forwarding to the latest `listener` rendered. */
export const useSubscription = <L extends (...args: never[]) => unknown>(
	subscribe: ((listener: L) => Release | void) | undefined,
	listener: L,
	{ beforePaint = false }: { beforePaint?: boolean } = {}
): void => {
	const latest = useLatestBeforePaint(listener);
	useLayoutEffect(
		() => (beforePaint ? subscribe?.(forwardTo(latest)) : undefined),
		[subscribe, beforePaint, latest]
	);
	useEffect(
		() => (beforePaint ? undefined : subscribe?.(forwardTo(latest))),
		[subscribe, beforePaint, latest]
	);
};

/** Runs the `leave` of the render that entered `key` when `key` changes or the component goes. */
export const useOnLeave = (
	key: unknown,
	leave: () => void,
	{ beforePaint = false }: { beforePaint?: boolean } = {}
): void => {
	useLayoutEffect(
		() => (beforePaint ? leave : undefined),
		// eslint-disable-next-line react-hooks/exhaustive-deps -- the leave of the render that entered key runs, not a later one, so leave is left out on purpose
		[key, beforePaint]
	);
	useEffect(
		() => (beforePaint ? undefined : leave),
		// eslint-disable-next-line react-hooks/exhaustive-deps -- the leave of the render that entered key runs, not a later one, so leave is left out on purpose
		[key, beforePaint]
	);
};
