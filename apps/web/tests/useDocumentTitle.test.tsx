import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useDocumentTitle } from '../src/hooks/useDocumentTitle.js';

const Probe = ({ title }: { title: string }) => {
	useDocumentTitle(title);
	return null;
};

describe('useDocumentTitle', () => {
	it('names the tab after the draw, and again when the title changes', () => {
		const { rerender } = render(<Probe title="Notes" />);
		expect(document.title).toBe('Notes');

		rerender(<Probe title="Shopping — Notes" />);
		expect(document.title).toBe('Shopping — Notes');
	});

	it('leaves the title alone when it did not change', () => {
		const { rerender } = render(<Probe title="Notes" />);
		document.title = 'Elsewhere';
		rerender(<Probe title="Notes" />);

		expect(document.title).toBe('Elsewhere');
	});
});
