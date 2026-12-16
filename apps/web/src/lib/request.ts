import { cell } from '@skysa/storage';

/** Where a request stands: still asking, answered, or failed. */
export type Requested<T> = Readonly<
	{ state: 'asking' } | { state: 'answered'; value: T } | { state: 'failed'; error: unknown }
>;

/** A store that asks while it has subscribers, for `useSyncExternalStore`. */
export interface Request<T> {
	readonly subscribe: (changed: () => void) => () => void;
	readonly current: () => Requested<T>;
	readonly again: () => void;
}

const ASKING: Requested<never> = { state: 'asking' };

/** A request asked on the first subscriber and abandoned with the last; an answer no one holds any more is released. */
export const createRequest = <T>(
	ask: (signal: AbortSignal) => Promise<T>,
	{ release }: { release?: (value: T) => void } = {}
): Request<T> => {
	const listeners = new Set<Readonly<{ changed: () => void }>>();
	const now = cell<Requested<T>>(ASKING);
	const asking = cell<AbortController | undefined>(undefined);

	const settle = (next: Requested<T>) => {
		const before = now.current;
		now.current = next;
		if (before.state === 'answered') release?.(before.value);
		[...listeners].forEach(({ changed }) => {
			changed();
		});
	};

	const start = () => {
		asking.current?.abort();
		const mine = new AbortController();
		asking.current = mine;
		new Promise<T>((resolve) => {
			resolve(ask(mine.signal));
		}).then(
			(value) => {
				if (asking.current !== mine) {
					release?.(value);
					return;
				}
				settle({ state: 'answered', value });
			},
			(error: unknown) => {
				if (asking.current !== mine) return;
				settle({ state: 'failed', error });
			}
		);
	};

	const stop = () => {
		asking.current?.abort();
		asking.current = undefined;
		const before = now.current;
		now.current = ASKING;
		if (before.state === 'answered') release?.(before.value);
	};

	const subscribe = (changed: () => void) => {
		const listener = { changed };
		listeners.add(listener);
		if (listeners.size === 1) start();
		return () => {
			if (!listeners.delete(listener)) return;
			if (listeners.size === 0) stop();
		};
	};

	return {
		subscribe,
		current: () => now.current,
		again: () => {
			if (listeners.size > 0) start();
		},
	};
};
