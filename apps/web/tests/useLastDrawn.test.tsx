import { act, render } from '@testing-library/react';
import { useEffect, useLayoutEffect } from 'react';
import { describe, expect, it } from 'vitest';

import { useLastDrawn, useLatestBeforePaint } from '../src/hooks/useLastDrawn.js';

describe('useLastDrawn', () => {
	it('is one ref for the life of the component, holding the last value rendered', () => {
		const seen: { current: number }[] = [];
		const Probe = ({ value }: { value: number }) => {
			const latest = useLastDrawn(value);
			seen.push(latest);
			return null;
		};
		const { rerender } = render(<Probe value={1} />);
		rerender(<Probe value={2} />);

		expect(seen[0]).toBe(seen.at(-1));
		expect(seen.at(-1)?.current).toBe(2);
	});

	it('is up to date for an effect declared after it', () => {
		const read: number[] = [];
		const Probe = ({ value }: { value: number }) => {
			const latest = useLastDrawn(value);
			useEffect(() => {
				read.push(latest.current);
			});
			return null;
		};
		const { rerender } = render(<Probe value={1} />);
		act(() => {
			rerender(<Probe value={2} />);
		});

		expect(read).toEqual([1, 2]);
	});

	it('still holds the value before for a passive cleanup', () => {
		const read: number[] = [];
		const Probe = ({ value }: { value: number }) => {
			const latest = useLastDrawn(value);
			useEffect(
				() => () => {
					read.push(latest.current);
				},
				[value, latest]
			);
			return null;
		};
		const { rerender, unmount } = render(<Probe value={1} />);
		act(() => {
			rerender(<Probe value={2} />);
		});
		unmount();

		expect(read).toEqual([1, 2]);
	});
});

describe('useLatestBeforePaint', () => {
	it('is written before any passive effect or layout effect declared after it', () => {
		const read: string[] = [];
		const Probe = ({ value }: { value: number }) => {
			const latest = useLatestBeforePaint(value);
			useLayoutEffect(() => {
				read.push(`layout ${latest.current}`);
			});
			useEffect(() => {
				read.push(`passive ${latest.current}`);
			});
			return null;
		};
		const { rerender } = render(<Probe value={1} />);
		act(() => {
			rerender(<Probe value={2} />);
		});

		expect(read).toEqual(['layout 1', 'passive 1', 'layout 2', 'passive 2']);
	});

	it('is written on every commit, even when the value is the same', () => {
		const seen: { current: () => number }[] = [];
		const Probe = ({ value }: { value: number }) => {
			const latest = useLatestBeforePaint(() => value);
			seen.push(latest);
			return null;
		};
		const { rerender } = render(<Probe value={1} />);
		rerender(<Probe value={1} />);
		rerender(<Probe value={3} />);

		expect(seen[0]).toBe(seen.at(-1));
		expect(seen.at(-1)?.current()).toBe(3);
	});
});
