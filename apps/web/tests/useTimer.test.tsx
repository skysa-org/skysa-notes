import { act, render, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTimeout, useTimer } from '../src/hooks/useTimer.js';

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

const advance = (ms: number) => {
	act(() => {
		vi.advanceTimersByTime(ms);
	});
};

describe('useTimeout', () => {
	const Probe = ({
		run,
		delay,
		keys,
	}: {
		run: () => void;
		delay: number | (() => number) | undefined;
		keys?: readonly unknown[];
	}) => {
		useTimeout(run, delay, keys);
		return null;
	};

	it('calls the latest run once the delay has passed', () => {
		const first = vi.fn();
		const latest = vi.fn();
		const { rerender } = render(<Probe run={first} delay={100} />);
		advance(60);
		rerender(<Probe run={latest} delay={100} />);
		advance(40);

		expect(first).not.toHaveBeenCalled();
		expect(latest).toHaveBeenCalledOnce();
		advance(500);
		expect(latest).toHaveBeenCalledOnce();
	});

	it('arms nothing while the delay is undefined, and arms when it is defined', () => {
		const run = vi.fn();
		const { rerender } = render(<Probe run={run} delay={undefined} />);
		advance(1000);
		expect(run).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);

		rerender(<Probe run={run} delay={10} />);
		advance(10);
		expect(run).toHaveBeenCalledOnce();
	});

	it('is cancelled when the delay becomes undefined, or the component goes', () => {
		const run = vi.fn();
		const { rerender, unmount } = render(<Probe run={run} delay={10} />);
		rerender(<Probe run={run} delay={undefined} />);
		advance(20);
		expect(run).not.toHaveBeenCalled();

		rerender(<Probe run={run} delay={10} />);
		unmount();
		advance(20);
		expect(run).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it('is armed again when a numeric delay or a key changes, and not otherwise', () => {
		const run = vi.fn();
		const { rerender } = render(<Probe run={run} delay={100} keys={['a']} />);
		advance(60);
		rerender(<Probe run={run} delay={100} keys={['a']} />);
		advance(40);
		expect(run).toHaveBeenCalledOnce();

		rerender(<Probe run={run} delay={50} keys={['a']} />);
		advance(30);
		rerender(<Probe run={run} delay={50} keys={['b']} />);
		advance(30);
		expect(run).toHaveBeenCalledOnce();
		advance(20);
		expect(run).toHaveBeenCalledTimes(2);
	});

	it('works a function delay out when it arms, and not again for a new function', () => {
		const run = vi.fn();
		const delay = vi.fn(() => 30);
		const { rerender } = render(<Probe run={run} delay={delay} />);
		advance(20);
		rerender(<Probe run={run} delay={() => 1000} />);
		advance(10);

		expect(delay).toHaveBeenCalledOnce();
		expect(run).toHaveBeenCalledOnce();
	});

	it('runs once through StrictMode', () => {
		const run = vi.fn();
		render(
			<StrictMode>
				<Probe run={run} delay={10} />
			</StrictMode>
		);
		advance(10);

		expect(run).toHaveBeenCalledOnce();
	});
});

describe('useTimer', () => {
	it('keeps one timer: arming again cancels the one before', () => {
		const { result } = renderHook(useTimer);
		const first = vi.fn();
		const second = vi.fn();
		result.current.arm(first, 100);
		result.current.arm(second, 50);
		advance(200);

		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
	});

	it('cancels by hand, more than once, and after it ran', () => {
		const { result } = renderHook(useTimer);
		const run = vi.fn();
		result.current.arm(run, 10);
		result.current.cancel();
		result.current.cancel();
		advance(20);
		expect(run).not.toHaveBeenCalled();

		result.current.arm(run, 10);
		advance(10);
		result.current.cancel();
		expect(run).toHaveBeenCalledOnce();
	});

	it('is the same timer every render', () => {
		const { result, rerender } = renderHook(useTimer);
		const first = result.current;
		rerender();

		expect(result.current).toBe(first);
		expect(result.current.arm).toBe(first.arm);
	});

	it('is cancelled when the component goes', () => {
		const { result, unmount } = renderHook(useTimer);
		const run = vi.fn();
		result.current.arm(run, 10);
		unmount();
		advance(20);

		expect(run).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it('still arms after StrictMode puts it back', () => {
		const { result } = renderHook(useTimer, { reactStrictMode: true });
		const run = vi.fn();
		result.current.arm(run, 10);
		advance(10);

		expect(run).toHaveBeenCalledOnce();
	});
});
