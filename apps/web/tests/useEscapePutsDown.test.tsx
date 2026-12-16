import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEscapePutsDown } from '../src/routes/-home/useMoving.js';
import type { Moving } from '../src/store/rearrange.js';

const picked: Moving = { kind: 'note', id: 'n1', path: 'a/b.md', name: 'b' };

afterEach(cleanup);

describe('useEscapePutsDown', () => {
	it('puts down what is moving on Escape anywhere in the document', () => {
		const setMoving = vi.fn();
		renderHook(() => {
			useEscapePutsDown(picked, setMoving);
		});
		fireEvent.keyDown(document.body, { key: 'Enter' });
		expect(setMoving).not.toHaveBeenCalled();
		fireEvent.keyDown(document.body, { key: 'Escape' });
		expect(setMoving).toHaveBeenCalledExactlyOnceWith(null);
	});

	it('does not listen while nothing is moving, nor after it goes', () => {
		const setMoving = vi.fn();
		const { rerender, unmount } = renderHook(
			({ moving }: { moving: Moving | null }) => {
				useEscapePutsDown(moving, setMoving);
			},
			{ initialProps: { moving: null as Moving | null } }
		);
		fireEvent.keyDown(document, { key: 'Escape' });
		expect(setMoving).not.toHaveBeenCalled();
		rerender({ moving: picked });
		fireEvent.keyDown(document, { key: 'Escape' });
		expect(setMoving).toHaveBeenCalledTimes(1);
		rerender({ moving: null });
		fireEvent.keyDown(document, { key: 'Escape' });
		unmount();
		fireEvent.keyDown(document, { key: 'Escape' });
		expect(setMoving).toHaveBeenCalledTimes(1);
	});

	it('calls the setter of the latest render', () => {
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = renderHook(
			({ setMoving }: { setMoving: (moving: Moving | null) => void }) => {
				useEscapePutsDown(picked, setMoving);
			},
			{ initialProps: { setMoving: first } }
		);
		rerender({ setMoving: second });
		fireEvent.keyDown(document, { key: 'Escape' });
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledExactlyOnceWith(null);
	});
});
