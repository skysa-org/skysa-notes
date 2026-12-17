import { dropConnectCode, holdAcceptedCode } from '@skysa/client';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useHeldCode } from '../src/components/sources/connect/ConnectCode.js';

const CODE = 'K7QM-2XRD';
const DAY_S = 86_400;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(() => {
	cleanup();
	dropConnectCode();
	vi.useRealTimers();
});

describe('useHeldCode', () => {
	it('draws again when the held code changes', () => {
		const { result } = renderHook(() => useHeldCode(() => undefined));
		expect(result.current).toBeUndefined();
		act(() => {
			holdAcceptedCode(CODE, { expiresIn: 60 });
		});
		expect(result.current?.code).toBe(CODE);
		act(() => {
			dropConnectCode();
		});
		expect(result.current).toBeUndefined();
	});

	it('tells of the lapse once the hold has run out, and not before', () => {
		holdAcceptedCode(CODE, { expiresIn: 60 });
		const onLapse = vi.fn();
		const { result } = renderHook(() => useHeldCode(onLapse));
		expect(result.current?.code).toBe(CODE);
		act(() => {
			vi.advanceTimersByTime(59_000);
		});
		expect(onLapse).not.toHaveBeenCalled();
		act(() => {
			vi.advanceTimersByTime(1_100);
		});
		expect(onLapse).toHaveBeenCalledWith(CODE);
		expect(result.current).toBeUndefined();
	});

	it('waits out a hold longer than one timer can count', () => {
		holdAcceptedCode(CODE, { expiresIn: 40 * DAY_S });
		const onLapse = vi.fn();
		renderHook(() => useHeldCode(onLapse));
		act(() => {
			vi.advanceTimersByTime(2 ** 31);
		});
		expect(onLapse).not.toHaveBeenCalled();
		act(() => {
			vi.advanceTimersByTime(40 * DAY_S * 1000 - 2 ** 31 + 100);
		});
		expect(onLapse).toHaveBeenCalledWith(CODE);
	});

	it('is told nothing once it has gone', () => {
		holdAcceptedCode(CODE, { expiresIn: 60 });
		const onLapse = vi.fn();
		const { unmount } = renderHook(() => useHeldCode(onLapse));
		unmount();
		act(() => {
			vi.advanceTimersByTime(61_000);
		});
		expect(onLapse).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});
});
