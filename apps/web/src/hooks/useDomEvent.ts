import { useEffect } from 'react';

import { type Held, resolveHeld } from './target.js';
import { useLastDrawn } from './useLastDrawn.js';

interface DomEventOptions {
	readonly enabled?: boolean;
	readonly capture?: boolean;
	readonly passive?: boolean;
}

interface UseDomEvent {
	<K extends keyof WindowEventMap>(
		target: Held<Window>,
		type: K,
		listener: (event: WindowEventMap[K]) => void,
		options?: DomEventOptions
	): void;
	<K extends keyof DocumentEventMap>(
		target: Held<Document>,
		type: K,
		listener: (event: DocumentEventMap[K]) => void,
		options?: DomEventOptions
	): void;
	<K extends keyof HTMLElementEventMap>(
		target: Held<HTMLElement>,
		type: K,
		listener: (event: HTMLElementEventMap[K]) => void,
		options?: DomEventOptions
	): void;
	<E extends Event = Event>(
		target: Held<EventTarget>,
		type: string,
		listener: (event: E) => void,
		options?: DomEventOptions
	): void;
}

/** Listens for `type` on `target` while enabled, always calling the latest listener rendered. */
export const useDomEvent: UseDomEvent = <E extends Event>(
	target: Held<EventTarget>,
	type: string,
	listener: (event: E) => void,
	{ enabled = true, capture = false, passive }: DomEventOptions = {}
): void => {
	const latest = useLastDrawn(listener);
	useEffect(() => {
		const element = enabled ? resolveHeld(target) : undefined;
		if (element === null || element === undefined) return undefined;
		const hear = (event: Event) => {
			latest.current(event as E);
		};
		element.addEventListener(type, hear, { capture, passive });
		return () => {
			element.removeEventListener(type, hear, { capture });
		};
	}, [target, type, enabled, capture, passive, latest]);
};
