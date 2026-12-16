import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFocusedItem } from '../src/components/ui/windowing.js';

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useFocusedItem', () => {
	it('lets go of the item only once the focus has settled elsewhere', () => {
		const { result } = renderHook(useFocusedItem);
		act(() => {
			result.current.focusIn('a');
		});
		act(() => {
			result.current.focusOut();
		});
		expect(result.current.focusedId).toBe('a');

		act(() => {
			vi.advanceTimersByTime(0);
		});
		expect(result.current.focusedId).toBeUndefined();
	});

	it('keeps the item a blur moved within, the focus arriving before the settle', () => {
		const { result } = renderHook(useFocusedItem);
		act(() => {
			result.current.focusIn('a');
			result.current.focusOut();
			result.current.focusIn('b');
		});
		act(() => {
			vi.advanceTimersByTime(10);
		});
		expect(result.current.focusedId).toBe('b');
	});

	it('hands out the same handlers on every draw', () => {
		const { result, rerender } = renderHook(useFocusedItem);
		const { focusIn, focusOut } = result.current;
		rerender();
		expect(result.current.focusIn).toBe(focusIn);
		expect(result.current.focusOut).toBe(focusOut);
	});

	it('settles nothing after it has gone', () => {
		const { result, unmount } = renderHook(useFocusedItem);
		act(() => {
			result.current.focusIn('a');
			result.current.focusOut();
		});
		unmount();
		expect(vi.getTimerCount()).toBe(0);
	});
});
