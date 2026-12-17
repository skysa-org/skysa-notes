import { render } from '@testing-library/react';
import type { RefObject } from 'react';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';

import { useDrawn } from '../src/hooks/useDrawn.js';

describe('useDrawn', () => {
	const seen: Readonly<RefObject<boolean>>[] = [];
	const firstRead: boolean[] = [];
	const Probe = () => {
		const drawn = useDrawn();
		seen.push(drawn);
		return null;
	};

	it('is true from the first render until the component goes', () => {
		seen.length = 0;
		const ReadsAtOnce = () => {
			const drawn = useDrawn();
			firstRead.push(drawn.current);
			return null;
		};
		render(<ReadsAtOnce />);
		expect(firstRead[0]).toBe(true);

		const { unmount } = render(<Probe />);
		const drawn = seen[0];
		expect(drawn?.current).toBe(true);
		unmount();
		expect(drawn?.current).toBe(false);
	});

	it('is true again after StrictMode puts it back', () => {
		seen.length = 0;
		const { unmount } = render(
			<StrictMode>
				<Probe />
			</StrictMode>
		);
		const drawn = seen.at(-1);
		expect(drawn?.current).toBe(true);
		unmount();
		expect(drawn?.current).toBe(false);
	});
});
