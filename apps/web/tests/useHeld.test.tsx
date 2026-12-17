import { render } from '@testing-library/react';
import { StrictMode, useCallback, useLayoutEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useHeld, useOnLeave, useSubscription } from '../src/hooks/useHeld.js';

describe('useHeld', () => {
	const Holds = ({
		name,
		log,
		beforePaint,
	}: {
		name: string;
		log: string[];
		beforePaint?: boolean;
	}) => {
		const hold = useCallback(() => {
			log.push(`take ${name}`);
			return () => {
				log.push(`release ${name}`);
			};
		}, [name, log]);
		useHeld(hold, { beforePaint });
		useLayoutEffect(() => {
			log.push('layout');
		}, [log]);
		return null;
	};

	it('takes the hold after the draw and releases it when the hold changes or the component goes', () => {
		const log: string[] = [];
		const { rerender, unmount } = render(<Holds name="a" log={log} />);
		rerender(<Holds name="a" log={log} />);
		rerender(<Holds name="b" log={log} />);
		unmount();

		expect(log).toEqual(['layout', 'take a', 'release a', 'take b', 'release b']);
	});

	it('before paint, takes it ahead of a layout effect declared after it', () => {
		const log: string[] = [];
		render(<Holds name="a" log={log} beforePaint />);

		expect(log).toEqual(['take a', 'layout']);
	});

	it('takes nothing for no hold, and releases a hold taken once it is given', () => {
		const released = vi.fn();
		const taken = vi.fn(() => released);
		const Probe = ({ hold }: { hold: (() => () => void) | undefined }) => {
			useHeld(hold);
			return null;
		};
		const { rerender, unmount } = render(<Probe hold={undefined} />);
		rerender(<Probe hold={taken} />);
		expect(released).not.toHaveBeenCalled();
		unmount();
		expect(taken).toHaveBeenCalledOnce();
		expect(released).toHaveBeenCalledOnce();
	});

	it('releases and takes again through StrictMode', () => {
		const log: string[] = [];
		render(
			<StrictMode>
				<Holds name="a" log={log} />
			</StrictMode>
		);

		expect(log.filter((line) => line !== 'layout')).toEqual(['take a', 'release a', 'take a']);
	});
});

describe('useSubscription', () => {
	const source = () => {
		const listeners = new Set<(word: string) => number>();
		const subscribe = vi.fn((listener: (word: string) => number) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		});
		const say = (word: string) => [...listeners].map((listener) => listener(word));
		return { subscribe, say, listeners };
	};

	it('forwards arguments and the answer to the latest listener, subscribing once', () => {
		const { subscribe, say } = source();
		const Probe = ({ add }: { add: number }) => {
			useSubscription(subscribe, (word: string) => word.length + add);
			return null;
		};
		const { rerender } = render(<Probe add={0} />);
		rerender(<Probe add={10} />);

		expect(say('four')).toEqual([14]);
		expect(subscribe).toHaveBeenCalledOnce();
	});

	it('unsubscribes when it goes, or when subscribe changes', () => {
		const one = source();
		const two = source();
		const Probe = ({ subscribe }: { subscribe: typeof one.subscribe }) => {
			useSubscription(subscribe, () => 1);
			return null;
		};
		const { rerender, unmount } = render(<Probe subscribe={one.subscribe} />);
		rerender(<Probe subscribe={two.subscribe} />);
		expect(one.listeners.size).toBe(0);
		expect(two.listeners.size).toBe(1);

		unmount();
		expect(two.listeners.size).toBe(0);
	});

	it('lets a subscribe that calls at once reach the render being committed', () => {
		const heard: string[] = [];
		const Probe = ({
			word,
			subscribe,
		}: {
			word: string;
			subscribe: (listener: () => void) => void;
		}) => {
			useSubscription(subscribe, () => {
				heard.push(word);
			});
			return null;
		};
		const calls = (listener: () => void) => {
			listener();
		};
		const callsToo = (listener: () => void) => {
			listener();
		};
		const { rerender } = render(<Probe word="first" subscribe={calls} />);
		rerender(<Probe word="second" subscribe={callsToo} />);

		expect(heard).toEqual(['first', 'second']);
	});

	it('subscribes before paint when asked', () => {
		const order: string[] = [];
		const Probe = () => {
			useSubscription(
				() => {
					order.push('subscribed');
				},
				() => undefined,
				{ beforePaint: true }
			);
			useLayoutEffect(() => {
				order.push('layout');
			}, []);
			return null;
		};
		render(<Probe />);

		expect(order).toEqual(['subscribed', 'layout']);
	});

	it('is subscribed once, at the end, through StrictMode', () => {
		const { subscribe, listeners } = source();
		render(
			<StrictMode>
				<Wrapped subscribe={subscribe} />
			</StrictMode>
		);

		expect(listeners.size).toBe(1);
	});

	const Wrapped = ({ subscribe }: { subscribe: ReturnType<typeof source>['subscribe'] }) => {
		useSubscription(subscribe, () => 0);
		return null;
	};
});

describe('useOnLeave', () => {
	const Visits = ({
		place,
		log,
		beforePaint,
	}: {
		place: string;
		log: string[];
		beforePaint?: boolean;
	}) => {
		useOnLeave(
			place,
			() => {
				log.push(`leave ${place}`);
			},
			{ beforePaint }
		);
		return null;
	};

	it('runs the leave of the render that entered, when the key changes and when it goes', () => {
		const log: string[] = [];
		const { rerender, unmount } = render(<Visits place="a" log={log} />);
		rerender(<Visits place="a" log={log} />);
		expect(log).toEqual([]);

		rerender(<Visits place="b" log={log} />);
		expect(log).toEqual(['leave a']);

		unmount();
		expect(log).toEqual(['leave a', 'leave b']);
	});

	it('leaves before paint when asked', () => {
		const order: string[] = [];
		const Probe = ({ place }: { place: string }) => {
			useOnLeave(place, () => order.push(`leave ${place}`), { beforePaint: true });
			useLayoutEffect(() => {
				order.push(`layout ${place}`);
			}, [place]);
			return null;
		};
		const { rerender } = render(<Probe place="a" />);
		rerender(<Probe place="b" />);

		expect(order).toEqual(['layout a', 'leave a', 'layout b']);
	});
});
