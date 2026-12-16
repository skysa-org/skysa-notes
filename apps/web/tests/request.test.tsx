import { act, render, screen } from '@testing-library/react';
import { StrictMode, useMemo, useSyncExternalStore } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { createRequest, type Requested } from '../src/lib/request.js';

const deferred = <T,>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
};

const asker = <T,>() => {
	const asked: { signal: AbortSignal; answer: ReturnType<typeof deferred<T>> }[] = [];
	const ask = vi.fn((signal: AbortSignal) => {
		const answer = deferred<T>();
		asked.push({ signal, answer });
		return answer.promise;
	});
	return { ask, asked };
};

const settled = () =>
	act(async () => {
		await Promise.resolve();
	});

describe('a request store', () => {
	it('asks nothing until someone subscribes', () => {
		const { ask } = asker<number>();
		const request = createRequest(ask);
		expect(request.current()).toEqual({ state: 'asking' });
		expect(ask).not.toHaveBeenCalled();
		request.subscribe(vi.fn());
		expect(ask).toHaveBeenCalledOnce();
	});

	it('asks once for many subscribers and tells each of them the answer', async () => {
		const { ask, asked } = asker<number>();
		const request = createRequest(ask);
		const one = vi.fn();
		const two = vi.fn();
		request.subscribe(one);
		request.subscribe(two);
		asked[0]?.answer.resolve(4);
		await settled();
		expect(ask).toHaveBeenCalledOnce();
		expect(request.current()).toEqual({ state: 'answered', value: 4 });
		expect(one).toHaveBeenCalledOnce();
		expect(two).toHaveBeenCalledOnce();
	});

	it('hands back the same snapshot until something changes', async () => {
		const { ask, asked } = asker<number>();
		const request = createRequest(ask);
		request.subscribe(vi.fn());
		const asking = request.current();
		expect(request.current()).toBe(asking);
		asked[0]?.answer.resolve(1);
		await settled();
		const answered = request.current();
		expect(answered).not.toBe(asking);
		expect(request.current()).toBe(answered);
	});

	it('turns a rejection, or a throw, into a failure', async () => {
		const failure = new Error('no');
		const { ask, asked } = asker<number>();
		const rejected = createRequest(ask);
		rejected.subscribe(vi.fn());
		asked[0]?.answer.reject(failure);
		await settled();
		expect(rejected.current()).toEqual({ state: 'failed', error: failure });

		const thrown = createRequest<number>(() => {
			throw failure;
		});
		thrown.subscribe(vi.fn());
		await settled();
		expect(thrown.current()).toEqual({ state: 'failed', error: failure });
	});

	it('aborts and starts over when the last subscriber goes, releasing what it held', async () => {
		const release = vi.fn();
		const { ask, asked } = asker<string>();
		const request = createRequest(ask, { release });
		const stop = request.subscribe(vi.fn());
		asked[0]?.answer.resolve('picture');
		await settled();

		stop();
		stop();

		expect(asked[0]?.signal.aborted).toBe(true);
		expect(release).toHaveBeenCalledExactlyOnceWith('picture');
		expect(request.current()).toEqual({ state: 'asking' });

		request.subscribe(vi.fn());
		expect(ask).toHaveBeenCalledTimes(2);
	});

	it('keeps asking while one subscriber of two is left', () => {
		const { ask, asked } = asker<number>();
		const request = createRequest(ask);
		const first = request.subscribe(vi.fn());
		request.subscribe(vi.fn());
		first();
		expect(asked[0]?.signal.aborted).toBe(false);
	});

	it('releases and drops an answer that lands after it was abandoned', async () => {
		const release = vi.fn();
		const changed = vi.fn();
		const { ask, asked } = asker<string>();
		const request = createRequest(ask, { release });
		request.subscribe(changed)();
		asked[0]?.answer.resolve('late');
		await settled();
		expect(release).toHaveBeenCalledExactlyOnceWith('late');
		expect(request.current()).toEqual({ state: 'asking' });
		expect(changed).not.toHaveBeenCalled();
	});

	it('drops a failure that lands after it was abandoned', async () => {
		const { ask, asked } = asker<number>();
		const request = createRequest(ask);
		request.subscribe(vi.fn())();
		asked[0]?.answer.reject(new Error('aborted'));
		await settled();
		expect(request.current()).toEqual({ state: 'asking' });
	});

	it('asks again, keeping the last answer until the new one, and releases the one it replaced', async () => {
		const release = vi.fn();
		const { ask, asked } = asker<string>();
		const request = createRequest(ask, { release });
		request.subscribe(vi.fn());
		asked[0]?.answer.resolve('first');
		await settled();

		request.again();
		expect(ask).toHaveBeenCalledTimes(2);
		expect(request.current()).toEqual({ state: 'answered', value: 'first' });

		asked[1]?.answer.resolve('second');
		await settled();
		expect(request.current()).toEqual({ state: 'answered', value: 'second' });
		expect(release).toHaveBeenCalledExactlyOnceWith('first');
	});

	it('asked again before the first answer, drops the first', async () => {
		const release = vi.fn();
		const { ask, asked } = asker<string>();
		const request = createRequest(ask, { release });
		request.subscribe(vi.fn());
		request.again();
		expect(asked[0]?.signal.aborted).toBe(true);
		asked[1]?.answer.resolve('second');
		asked[0]?.answer.resolve('first');
		await settled();
		expect(request.current()).toEqual({ state: 'answered', value: 'second' });
		expect(release).toHaveBeenCalledExactlyOnceWith('first');
	});

	it('asks nothing again with no one subscribed', () => {
		const { ask } = asker<number>();
		createRequest(ask).again();
		expect(ask).not.toHaveBeenCalled();
	});

	it('is read by a component, through StrictMode, and released when it goes', async () => {
		const release = vi.fn();
		const { ask, asked } = asker<string>();
		const Shows = () => {
			const request = useMemo(() => createRequest(ask, { release }), []);
			const now: Requested<string> = useSyncExternalStore(request.subscribe, request.current);
			return <p>{now.state === 'answered' ? now.value : now.state}</p>;
		};
		const { unmount } = render(
			<StrictMode>
				<Shows />
			</StrictMode>
		);
		expect(screen.getByText('asking')).toBeDefined();
		const live = asked.at(-1);
		expect(asked.filter(({ signal }) => !signal.aborted)).toEqual([live]);

		live?.answer.resolve('shown');
		await settled();
		expect(screen.getByText('shown')).toBeDefined();

		unmount();
		expect(release).toHaveBeenCalledWith('shown');
		expect(live?.signal.aborted).toBe(true);
	});
});
