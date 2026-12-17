import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';

import { useEditorSync } from '../src/hooks/useEditorSync.js';

const Probe = ({
	ready,
	keys,
	log,
	word = 'a',
}: {
	ready: boolean;
	keys?: readonly unknown[];
	log: string[];
	word?: string;
}) => {
	useEditorSync(
		ready,
		() => {
			log.push(`sync ${word}`);
			return () => {
				log.push(`undo ${word}`);
			};
		},
		keys
	);
	return null;
};

describe('useEditorSync', () => {
	it('does nothing until the editor is ready', () => {
		const log: string[] = [];
		const { rerender } = render(<Probe ready={false} log={log} />);
		rerender(<Probe ready={false} log={log} />);
		expect(log).toEqual([]);

		rerender(<Probe ready log={log} />);
		expect(log).toEqual(['sync a']);
	});

	it('without keys, syncs after every draw while ready', () => {
		const log: string[] = [];
		const { rerender, unmount } = render(<Probe ready log={log} />);
		rerender(<Probe ready log={log} word="b" />);
		rerender(<Probe ready={false} log={log} word="c" />);
		unmount();

		expect(log).toEqual(['sync a', 'undo a', 'sync b', 'undo b']);
	});

	it('with keys, syncs when ready or a key changed', () => {
		const log: string[] = [];
		const { rerender } = render(<Probe ready log={log} keys={['x']} />);
		rerender(<Probe ready log={log} keys={['x']} word="b" />);
		rerender(<Probe ready log={log} keys={['y']} word="c" />);
		rerender(<Probe ready={false} log={log} keys={['y']} word="d" />);
		rerender(<Probe ready log={log} keys={['y']} word="e" />);

		expect(log).toEqual(['sync a', 'undo a', 'sync c', 'undo c', 'sync e']);
	});

	it('is undone and redone through StrictMode', () => {
		const log: string[] = [];
		render(
			<StrictMode>
				<Probe ready log={log} keys={[]} />
			</StrictMode>
		);

		expect(log).toEqual(['sync a', 'undo a', 'sync a']);
	});
});
