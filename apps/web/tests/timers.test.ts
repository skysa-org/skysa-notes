import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	afterThis,
	every,
	nextFrame,
	nextTask,
	setTimer,
	sleep,
	whenIdle,
} from '../src/lib/timers.js';

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('the one timer module', () => {
	it('runs a timer once, after its time', () => {
		const run = vi.fn();
		setTimer(run, 100);
		vi.advanceTimersByTime(99);
		expect(run).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(run).toHaveBeenCalledOnce();
		vi.advanceTimersByTime(1000);
		expect(run).toHaveBeenCalledOnce();
	});

	it('cancels a timer, twice or after it ran, without complaint', () => {
		const run = vi.fn();
		const cancel = setTimer(run, 100);
		cancel();
		cancel();
		vi.advanceTimersByTime(200);
		expect(run).not.toHaveBeenCalled();

		const ran = setTimer(run, 10);
		vi.advanceTimersByTime(10);
		expect(() => {
			ran();
			ran();
		}).not.toThrow();
		expect(run).toHaveBeenCalledOnce();
	});

	it('repeats until cancelled', () => {
		const run = vi.fn();
		const cancel = every(run, 50);
		vi.advanceTimersByTime(160);
		expect(run).toHaveBeenCalledTimes(3);
		cancel();
		vi.advanceTimersByTime(500);
		expect(run).toHaveBeenCalledTimes(3);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('sleeps for its time', async () => {
		const woke = vi.fn();
		const sleeping = sleep(30).then(woke);
		await vi.advanceTimersByTimeAsync(29);
		expect(woke).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await sleeping;
		expect(woke).toHaveBeenCalledOnce();
	});

	it('runs after this task and before any timer', async () => {
		vi.useRealTimers();
		const order: string[] = [];
		setTimer(() => order.push('timer'), 0);
		afterThis(() => order.push('after this'));
		order.push('this');
		await new Promise<void>((resolve) => {
			setTimer(resolve, 5);
		});
		expect(order).toEqual(['this', 'after this', 'timer']);
	});

	it('hands the thread back for a task of its own, without a timer', async () => {
		const order: string[] = [];
		const handed = nextTask().then(() => order.push('next task'));
		afterThis(() => order.push('after this'));
		await handed;
		expect(order).toEqual(['after this', 'next task']);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('asks the window it is given for a frame, and cancels it', () => {
		const requestAnimationFrame = vi.fn(() => 7);
		const cancelAnimationFrame = vi.fn();
		const run = vi.fn();
		const cancel = nextFrame(run, { requestAnimationFrame, cancelAnimationFrame });
		expect(run).not.toHaveBeenCalled();
		const [[frame]] = requestAnimationFrame.mock.calls as unknown as [[FrameRequestCallback]];
		frame(16);
		expect(run).toHaveBeenCalledWith();
		cancel();
		expect(cancelAnimationFrame).toHaveBeenCalledWith(7);
	});

	it('looks the frame up on the global window when none is given', () => {
		const requestAnimationFrame = vi.fn(() => 3);
		const cancelAnimationFrame = vi.fn();
		vi.stubGlobal('requestAnimationFrame', requestAnimationFrame);
		vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame);
		nextFrame(vi.fn())();
		expect(requestAnimationFrame).toHaveBeenCalledOnce();
		expect(cancelAnimationFrame).toHaveBeenCalledWith(3);
	});

	it('waits for idle where the browser can say, with a deadline', () => {
		const requestIdleCallback = vi.fn(() => 9);
		const cancelIdleCallback = vi.fn();
		vi.stubGlobal('requestIdleCallback', requestIdleCallback);
		vi.stubGlobal('cancelIdleCallback', cancelIdleCallback);
		const run = vi.fn();
		const cancel = whenIdle(run);
		expect(requestIdleCallback).toHaveBeenCalledWith(run, { timeout: 2000 });
		cancel();
		expect(cancelIdleCallback).toHaveBeenCalledWith(9);
	});

	it('waits a moment where the browser cannot say when it is idle', () => {
		vi.stubGlobal('requestIdleCallback', undefined);
		const run = vi.fn();
		whenIdle(run);
		vi.advanceTimersByTime(49);
		expect(run).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(run).toHaveBeenCalledOnce();

		const cancelled = vi.fn();
		whenIdle(cancelled)();
		vi.advanceTimersByTime(100);
		expect(cancelled).not.toHaveBeenCalled();
	});

	it('uses whatever timer is the global one when it is called', () => {
		const setTimeout = vi.fn(() => 1);
		const clearTimeout = vi.fn();
		vi.stubGlobal('setTimeout', setTimeout);
		vi.stubGlobal('clearTimeout', clearTimeout);
		setTimer(vi.fn(), 5)();
		expect(setTimeout).toHaveBeenCalledOnce();
		expect(clearTimeout).toHaveBeenCalledWith(1);
	});
});
