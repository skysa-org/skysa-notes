import { render, screen } from '@testing-library/react';
import { StrictMode, useLayoutEffect, useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useFocusOn } from '../src/hooks/useFocusOn.js';

const Fields = ({
	when,
	pick,
	select,
}: {
	when: string;
	pick: (was: string | undefined) => 'first' | 'second' | undefined;
	select?: boolean;
}) => {
	const first = useRef<HTMLInputElement>(null);
	const second = useRef<HTMLInputElement>(null);
	useFocusOn(
		when,
		(was) => {
			const which = pick(was);
			if (which === undefined) return undefined;
			return which === 'first' ? first.current : second.current;
		},
		{ select }
	);
	return (
		<>
			<input ref={first} aria-label="first" defaultValue="one" />
			<input ref={second} aria-label="second" defaultValue="two" />
		</>
	);
};

describe('useFocusOn', () => {
	it('focuses on mount, told nothing came before', () => {
		const pick = vi.fn(() => 'second' as const);
		render(<Fields when="open" pick={pick} />);

		expect(pick).toHaveBeenCalledExactlyOnceWith(undefined);
		expect(document.activeElement).toBe(screen.getByLabelText('second'));
	});

	it('focuses again only when `when` changed, told what it was', () => {
		const pick = vi.fn((was: string | undefined) => (was === undefined ? 'first' : 'second'));
		const { rerender } = render(<Fields when="a" pick={pick} />);
		rerender(<Fields when="a" pick={pick} />);
		expect(pick).toHaveBeenCalledOnce();

		rerender(<Fields when="b" pick={pick} />);
		expect(pick).toHaveBeenLastCalledWith('a');
		expect(document.activeElement).toBe(screen.getByLabelText('second'));
	});

	it('leaves the focus alone when there is nothing to focus', () => {
		render(<Fields when="a" pick={() => undefined} />);

		expect(document.activeElement).toBe(document.body);
	});

	it('selects the text when asked', () => {
		render(<Fields when="a" pick={() => 'first'} select />);
		const first = screen.getByLabelText<HTMLInputElement>('first');

		expect(first.selectionStart).toBe(0);
		expect(first.selectionEnd).toBe(3);
	});

	it('passes preventScroll on', () => {
		const focus = vi.spyOn(HTMLElement.prototype, 'focus');
		const Probe = () => {
			const button = useRef<HTMLButtonElement>(null);
			useFocusOn(1, () => button.current, { preventScroll: true });
			return <button ref={button} type="button" />;
		};
		render(<Probe />);

		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
		focus.mockRestore();
	});

	it('before paint, focuses ahead of a layout effect declared after it', () => {
		const seen: (Element | null)[] = [];
		const Probe = () => {
			const button = useRef<HTMLButtonElement>(null);
			useFocusOn(1, () => button.current, { beforePaint: true });
			useLayoutEffect(() => {
				seen.push(document.activeElement);
			}, []);
			return <button ref={button} type="button" />;
		};
		render(<Probe />);

		expect(seen).toEqual([screen.getByRole('button')]);
	});

	it('focuses as mounted again under StrictMode', () => {
		const pick = vi.fn(() => 'first' as const);
		render(
			<StrictMode>
				<Fields when="a" pick={pick} />
			</StrictMode>
		);

		expect(pick.mock.calls).toEqual([[undefined], [undefined]]);
		expect(document.activeElement).toBe(screen.getByLabelText('first'));
	});
});
