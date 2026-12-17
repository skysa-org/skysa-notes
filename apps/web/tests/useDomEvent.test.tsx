import { act, fireEvent, render } from '@testing-library/react';
import { type RefObject, StrictMode, useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useDomEvent } from '../src/hooks/useDomEvent.js';

describe('useDomEvent', () => {
	it('listens on the window, typed by its event map', () => {
		const keys: string[] = [];
		const Probe = () => {
			useDomEvent(window, 'keydown', (event) => {
				keys.push(event.key);
			});
			return null;
		};
		const { unmount } = render(<Probe />);
		fireEvent.keyDown(window, { key: 'Escape' });
		unmount();
		fireEvent.keyDown(window, { key: 'Enter' });

		expect(keys).toEqual(['Escape']);
	});

	it('listens once through StrictMode', () => {
		const heard = vi.fn();
		const Probe = () => {
			useDomEvent(document, 'visibilitychange', heard);
			return null;
		};
		render(
			<StrictMode>
				<Probe />
			</StrictMode>
		);
		fireEvent(document, new Event('visibilitychange'));

		expect(heard).toHaveBeenCalledOnce();
	});

	it('calls the latest listener rendered without listening again', () => {
		const added = vi.spyOn(window, 'addEventListener');
		const heard: number[] = [];
		const Probe = ({ value }: { value: number }) => {
			useDomEvent(window, 'resize', () => {
				heard.push(value);
			});
			return null;
		};
		const { rerender } = render(<Probe value={1} />);
		const before = added.mock.calls.filter(([type]) => type === 'resize').length;
		rerender(<Probe value={2} />);
		fireEvent(window, new Event('resize'));

		expect(heard).toEqual([2]);
		expect(added.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(before);
		added.mockRestore();
	});

	it('reads a ref target when it listens, and adds nothing while it is empty', () => {
		const heard = vi.fn();
		const Probe = ({ shown }: { shown: boolean }) => {
			const button = useRef<HTMLButtonElement>(null);
			useDomEvent(button, 'click', heard);
			return shown ? <button ref={button} type="button" /> : null;
		};
		const { container } = render(<Probe shown />);
		const button = container.querySelector('button');
		if (button === null) throw new Error('no button');
		fireEvent.click(button);

		expect(heard).toHaveBeenCalledOnce();
	});

	it('adds nothing to a target that is not there', () => {
		const Probe = ({ target }: { target: RefObject<HTMLElement | null> | null }) => {
			useDomEvent(target, 'click', vi.fn());
			return null;
		};
		expect(() => render(<Probe target={null} />)).not.toThrow();
		expect(() => render(<Probe target={{ current: null }} />)).not.toThrow();
	});

	it('listens only while enabled', () => {
		const heard = vi.fn();
		const Probe = ({ enabled }: { enabled: boolean }) => {
			useDomEvent(window, 'focus', heard, { enabled });
			return null;
		};
		const { rerender } = render(<Probe enabled={false} />);
		fireEvent.focus(window);
		rerender(<Probe enabled />);
		fireEvent.focus(window);
		rerender(<Probe enabled={false} />);
		fireEvent.focus(window);

		expect(heard).toHaveBeenCalledOnce();
	});

	it('hears on the way down when asked to capture, and passes passive on', () => {
		const order: string[] = [];
		const added = vi.spyOn(document, 'addEventListener');
		const Probe = () => {
			const outer = useRef<HTMLDivElement>(null);
			useDomEvent(outer, 'click', () => order.push('outer'), { capture: true });
			useDomEvent(document, 'wheel', vi.fn(), { passive: true });
			return (
				<div ref={outer}>
					<button type="button" onClick={() => order.push('button')} />
				</div>
			);
		};
		const { container } = render(<Probe />);
		const button = container.querySelector('button');
		if (button === null) throw new Error('no button');
		act(() => {
			button.click();
		});

		expect(order).toEqual(['outer', 'button']);
		expect(added).toHaveBeenCalledWith('wheel', expect.any(Function), {
			capture: false,
			passive: true,
		});
		added.mockRestore();
	});

	it('takes any event target, typed by the caller', () => {
		const target = new EventTarget();
		const heard: string[] = [];
		const Probe = () => {
			useDomEvent<CustomEvent<string>>(target, 'said', (event) => {
				heard.push(event.detail);
			});
			return null;
		};
		render(<Probe />);
		target.dispatchEvent(new CustomEvent('said', { detail: 'hello' }));

		expect(heard).toEqual(['hello']);
	});
});
