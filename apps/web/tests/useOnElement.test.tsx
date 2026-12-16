import { render } from '@testing-library/react';
import { StrictMode, useLayoutEffect, useRef } from 'react';
import { describe, expect, it } from 'vitest';

import { useOnElement } from '../src/hooks/useOnElement.js';

const Probe = ({
	shown = true,
	keys,
	beforePaint,
	log,
	word = 'a',
}: {
	shown?: boolean;
	keys?: readonly unknown[];
	beforePaint?: boolean;
	log: string[];
	word?: string;
}) => {
	const box = useRef<HTMLDivElement>(null);
	useOnElement(
		box,
		(element) => {
			log.push(`run ${word} ${element.tagName}`);
			return () => {
				log.push(`undo ${word}`);
			};
		},
		{ keys, beforePaint }
	);
	return shown ? <div ref={box} /> : null;
};

describe('useOnElement', () => {
	it('without keys, runs after every draw, undoing the run before', () => {
		const log: string[] = [];
		const { rerender, unmount } = render(<Probe log={log} />);
		rerender(<Probe log={log} word="b" />);
		unmount();

		expect(log).toEqual(['run a DIV', 'undo a', 'run b DIV', 'undo b']);
	});

	it('with keys, runs only when a key changed, with the work of that draw', () => {
		const log: string[] = [];
		const { rerender } = render(<Probe log={log} keys={[1]} />);
		rerender(<Probe log={log} keys={[1]} word="b" />);
		rerender(<Probe log={log} keys={[2]} word="c" />);

		expect(log).toEqual(['run a DIV', 'undo a', 'run c DIV']);
	});

	it('with no keys at all, runs once per element', () => {
		const log: string[] = [];
		const { rerender } = render(<Probe log={log} keys={[]} />);
		rerender(<Probe log={log} keys={[]} word="b" />);
		rerender(<Probe log={log} keys={[]} shown={false} word="c" />);
		rerender(<Probe log={log} keys={[]} word="d" />);

		expect(log).toEqual(['run a DIV', 'undo a', 'run d DIV']);
	});

	it('never runs without an element', () => {
		const log: string[] = [];
		const { unmount } = render(<Probe log={log} shown={false} />);
		unmount();

		expect(log).toEqual([]);
	});

	it('runs again after StrictMode takes it away and puts it back', () => {
		const log: string[] = [];
		const { unmount } = render(
			<StrictMode>
				<Probe log={log} keys={[]} />
			</StrictMode>
		);
		unmount();

		expect(log).toEqual(['run a DIV', 'undo a', 'run a DIV', 'undo a']);
	});

	it('before paint, runs ahead of a layout effect declared after it', () => {
		const order: string[] = [];
		const Painted = ({ beforePaint }: { beforePaint: boolean }) => {
			const box = useRef<HTMLDivElement>(null);
			useOnElement(
				box,
				() => {
					order.push('work');
				},
				{ keys: [], beforePaint }
			);
			useLayoutEffect(() => {
				order.push('layout');
			}, []);
			return <div ref={box} />;
		};
		render(<Painted beforePaint />);
		expect(order).toEqual(['work', 'layout']);

		order.length = 0;
		render(<Painted beforePaint={false} />);
		expect(order).toEqual(['layout', 'work']);
	});

	it('takes the element itself as well as a ref', () => {
		const log: string[] = [];
		const element = document.createElement('span');
		const Given = ({ to }: { to: Element | null }) => {
			useOnElement(
				to,
				(found) => {
					log.push(found.tagName);
				},
				{ keys: [] }
			);
			return null;
		};
		const { rerender } = render(<Given to={null} />);
		rerender(<Given to={element} />);
		rerender(<Given to={element} />);

		expect(log).toEqual(['SPAN']);
	});
});
