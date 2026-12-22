import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
	ScratchModal,
	Scratchpad,
	type ScratchpadProps,
} from '../src/components/scratchpad/Scratchpad.js';
import { Toast } from '../src/components/ui/Toast.js';
import { LOCAL_CONNECTION_ID, type NoteRecord } from '../src/store/db.js';
import { CARD_WORDS } from '../src/store/scratchpad.js';
import { linksOpened as opened } from './linksOpened.js';
import { fence, sealed } from './secretHostFake.js';

/**
 * The scratchpad on screen (docs/ARCHITECTURE.md §7, "The scratchpad"): the
 * box to take a note in, the cards under it with the pinned first, what a card
 * shows of its note, and what its buttons ask the route to do.
 */

const card = (
	id: string,
	{
		title,
		body = '',
		frontmatter = null,
	}: { title?: string; body?: string; frontmatter?: string | null } = {}
): NoteRecord =>
	({
		connectionId: LOCAL_CONNECTION_ID,
		id,
		title: title ?? 'Untitled',
		body,
		frontmatter: title === undefined ? frontmatter : `title: ${title}\n${frontmatter ?? ''}`,
		path: title === undefined ? `.scratchpad/untitled-${id}.md` : `.scratchpad/${id}.md`,
		updatedAt: 0,
		createdAt: 0,
		dirty: 0,
		deletedLocally: 0,
	}) as NoteRecord;

const milk = card('3', { body: 'Milk\n' });

const renderPad = (props: Partial<ScratchpadProps> = {}) => {
	const calls = {
		onTake: vi.fn(),
		onCloseTake: vi.fn(),
		onOpen: vi.fn(),
		onMark: vi.fn(),
		onMove: vi.fn(),
		onDelete: vi.fn(),
	};
	render(
		<Scratchpad
			notes={[]}
			takingId={undefined}
			editor={undefined}
			openId={undefined}
			{...calls}
			{...props}
		/>
	);
	return calls;
};

const cardNames = () =>
	[...document.querySelectorAll('.scratch-card')].map(
		(element) => (element as HTMLElement).dataset.id
	);

describe('the cards', () => {
	it('put the pinned first, under a name of their own beside the rest', () => {
		renderPad({
			notes: [
				card('a', { body: 'One\n' }),
				card('b', { body: 'Two\n', frontmatter: 'pinned: true\n' }),
				card('c', { body: 'Three\n' }),
			],
		});
		expect(cardNames()).toEqual(['b', 'a', 'c']);
		const [pinned, others] = screen.getAllByRole('region', { name: /Pinned|Others/ });
		expect(within(pinned!).getByText('Two')).toBeDefined();
		expect(within(others!).getByText('One')).toBeDefined();
		expect(screen.getByRole('heading', { name: 'Pinned' })).toBeDefined();
		expect(screen.getByRole('heading', { name: 'Others' })).toBeDefined();
	});

	it('name no group where there is only one', () => {
		renderPad({ notes: [card('a', { body: 'One\n' }), card('b', { body: 'Two\n' })] });
		expect(screen.queryByRole('heading', { name: 'Others' })).toBeNull();
		expect(screen.queryByRole('heading', { name: 'Pinned' })).toBeNull();
	});

	it('leave out the note being taken until it is put down', () => {
		renderPad({
			notes: [card('a', { body: 'One\n' }), card('b', { body: 'Two\n' })],
			takingId: 'a',
			editor: <div>editor</div>,
		});
		expect(cardNames()).toEqual(['b']);
	});

	it('say what the scratchpad is for when there are none, and nothing while read', () => {
		renderPad({ notes: [] });
		expect(screen.getByText('Notes you take here show up as cards.')).toBeDefined();
		cleanup();
		renderPad({ notes: undefined });
		expect(screen.queryByText('Notes you take here show up as cards.')).toBeNull();
	});
});

describe('what a card shows', () => {
	it('is its name where it has one, over the opening of what it says', () => {
		renderPad({ notes: [card('trip', { title: 'Trip', body: 'Lisbon\n\nPorto\n' })] });
		const open = screen.getByRole('button', { name: /^Trip/ });
		expect(open.querySelector('.scratch-card-title')?.textContent).toBe('Trip');
		expect(
			[...open.querySelectorAll('.scratch-card-line')].map((line) => line.textContent)
		).toEqual(['Lisbon', 'Porto']);
	});

	it('is no name where it has none, and no "Untitled" either', () => {
		renderPad({ notes: [card('1', { body: 'Milk\n' })] });
		const open = screen.getByRole('button', { name: /^Milk/ });
		expect(open.querySelector('.scratch-card-title')).toBeNull();
		expect(screen.queryByText('Untitled')).toBeNull();
	});

	it('is "Secret" for a note with no name that opens with one, and never a picture', () => {
		renderPad({ notes: [card('1', { body: `${fence(sealed('the code'))}\n\nMilk\n` })] });
		expect(screen.getByRole('button', { name: 'Options for “Secret”' })).toBeDefined();
	});

	it('is a secret’s label for a note with no name that opens with one called something', () => {
		renderPad({
			notes: [card('1', { body: `${fence(sealed('the code'), 'Door code')}\n\nMilk\n` })],
		});
		expect(screen.getByRole('button', { name: 'Options for “Door code”' })).toBeDefined();
	});

	it('is "Empty note" for a note with nothing in it', () => {
		renderPad({ notes: [card('1')] });
		expect(screen.getByText('Empty note')).toBeDefined();
	});

	it(`is the first ${String(CARD_WORDS)} or so words, cut with "…"`, () => {
		const words = Array.from({ length: 80 }, (_, at) => `w${String(at)}`);
		renderPad({ notes: [card('1', { body: `${words.join(' ')}\n` })] });
		const line = document.querySelector('.scratch-card-line');
		expect(line?.textContent).toBe(`${words.slice(0, CARD_WORDS).join(' ')}…`);
	});

	it('sets its words as the note does', () => {
		renderPad({
			notes: [
				card('1', {
					body: '**Bold**, *slanted*, `code` and [a link](https://example.com)\n',
				}),
			],
		});
		const words = document.querySelector('.scratch-card-words');
		expect(words?.querySelector('strong')?.textContent).toBe('Bold');
		expect(words?.querySelector('em')?.textContent).toBe('slanted');
		expect(words?.querySelector('code')?.textContent).toBe('code');
		expect(words?.querySelector('.scratch-card-link')?.textContent).toBe('a link');
		// Words that say where they go, not a link: a link inside the card's
		// button is not one a page may have.
		expect(words?.querySelector('a')).toBeNull();
		expect(words?.querySelector('.scratch-card-link')?.getAttribute('data-href')).toBe(
			'https://example.com/'
		);
	});

	describe('with a link in it', () => {
		it('opens the link in the browser when its words are pressed, and not the card', () => {
			const seen = opened();
			const calls = renderPad({
				notes: [
					card('1', { body: 'See [the **bay** map](https://example.com/bay) today\n' }),
				],
			});
			fireEvent.click(screen.getByText('bay'));
			expect(seen).toEqual(['https://example.com/bay']);
			expect(calls.onOpen).not.toHaveBeenCalled();
		});

		it('opens the card when pressed anywhere else', () => {
			const seen = opened();
			const note = card('1', { body: 'See [the map](https://example.com/bay) today\n' });
			const calls = renderPad({ notes: [note] });
			fireEvent.click(screen.getByText('today', { exact: false }));
			expect(seen).toEqual([]);
			expect(calls.onOpen).toHaveBeenCalledWith(note);
		});

		it('is words, and opens the card, where it goes nowhere this app opens', () => {
			const seen = opened();
			const note = card('1', {
				body: '[A note](other.md) and [a script](javascript:alert(1))\n',
			});
			const calls = renderPad({ notes: [note] });
			const links = [...document.querySelectorAll('.scratch-card-link')];
			expect(links.map((link) => link.getAttribute('data-href'))).toEqual([null, null]);
			fireEvent.click(screen.getByText('a script'));
			expect(seen).toEqual([]);
			expect(calls.onOpen).toHaveBeenCalledWith(note);
		});
	});

	it('draws a picture where it is in the note, and says it in the card’s name', async () => {
		renderPad({
			notes: [card('1', { body: 'Beach\n\n![The bay](https://example.com/bay.jpg)\n' })],
		});
		const picture = await screen.findByRole('img', { name: 'The bay' });
		expect(picture.getAttribute('src')).toBe('https://example.com/bay.jpg');
		expect(picture.getAttribute('referrerpolicy')).toBe('no-referrer');
		expect(picture.closest('.scratch-card-picture')?.getAttribute('data-state')).toBe('ready');
		expect(screen.getByRole('button', { name: /^Beach\s?The bay$/ })).toBeDefined();
	});

	it('says a picture in words until it is got', async () => {
		renderPad({ notes: [card('1', { body: '![The bay](bay-1a2b3c4d.jpg)\n' })] });
		// Not beside the note on this device, nor anywhere to get it from.
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(screen.queryByRole('img')).toBeNull();
		expect(document.querySelector('.scratch-card-picture')?.textContent).toBe('The bay');
	});

	it('draws a file’s chip as the editor does: its kind and its name', () => {
		renderPad({
			notes: [card('1', { body: 'Paid: [Lamp receipt](lamp-receipt-1a2b3c4d.pdf)\n' })],
		});
		const chip = document.querySelector('.scratch-card-chip');
		expect(chip?.classList.contains('attachment-chip')).toBe(true);
		expect(chip?.querySelector('.attachment-icon svg')).not.toBeNull();
		expect(chip?.querySelector('.attachment-icon')?.getAttribute('aria-hidden')).toBe('true');
		expect(chip?.querySelector('.attachment-name')?.textContent).toBe('Lamp receipt');
		expect(screen.getByRole('button', { name: /^Paid:\s?Lamp receipt$/ })).toBeDefined();
	});

	it('says which lines start with a chip, which the stylesheet gives no room before', () => {
		renderPad({
			notes: [
				card('1', {
					body: '[Lamp receipt](lamp-receipt-1a2b3c4d.pdf)\n\nPaid: [Rug receipt](rug-receipt-1a2b3c4d.pdf)\n',
				}),
			],
		});

		const starting = [
			...document.querySelectorAll(
				'.scratch-card-words[data-embed-first] > .scratch-card-chip:first-child'
			),
		].map((chip) => chip.querySelector('.attachment-name')?.textContent);

		expect(starting).toEqual(['Lamp receipt']);
	});

	it('puts a space between two chips with nothing between them, as between two with one', () => {
		renderPad({
			notes: [
				card('1', {
					body: '[Lamp](lamp-1a2b3c4d.pdf)[Rug](rug-1a2b3c4d.pdf) [Desk](desk-1a2b3c4d.pdf)\n',
				}),
			],
		});

		expect(document.querySelector('.scratch-card-words')?.textContent).toBe('Lamp Rug Desk');
	});

	it('draws a list’s bullets, numbers and boxes, out of the card’s name', () => {
		renderPad({
			notes: [
				card('1', { body: '- Milk\n  - oat\n\n3. Third\n\n- [ ] Eggs\n- [x] Bread\n' }),
			],
		});
		const lines = [...document.querySelectorAll<HTMLElement>('.scratch-card-line')];
		expect(
			lines.map((line) => line.querySelector('.scratch-card-marker')?.textContent)
		).toEqual(['•', '◦', '3.', undefined, undefined]);
		const boxes = lines.map((line) => line.querySelector<HTMLElement>('.scratch-card-box'));
		expect(boxes.map((box) => box?.dataset.checked)).toEqual([
			undefined,
			undefined,
			undefined,
			'false',
			'true',
		]);
		expect(lines[4]?.dataset.done).toBe('true');
		for (const line of lines) {
			expect(
				line
					.querySelector('.scratch-card-marker, .scratch-card-box')
					?.getAttribute('aria-hidden')
			).toBe('true');
		}
		expect(
			screen.getByRole('button', { name: /^Milk\s?oat\s?Third\s?Eggs\s?Bread$/ })
		).toBeDefined();
	});

	it('shows its colour, for the glow to be drawn by', () => {
		renderPad({ notes: [card('1', { body: 'Milk\n', frontmatter: 'color: teal\n' })] });
		expect(document.querySelector<HTMLElement>('.scratch-card')?.dataset.color).toBe('teal');
	});
});

describe('a card’s buttons', () => {
	it('open its note', () => {
		const calls = renderPad({ notes: [milk] });
		fireEvent.click(screen.getByRole('button', { name: /^Milk/ }));
		expect(calls.onOpen).toHaveBeenCalledWith(milk);
	});

	it('pin it, and unpin it once it is', () => {
		const pinned = card('2', { body: 'Eggs\n', frontmatter: 'pinned: true\n' });
		const calls = renderPad({ notes: [milk, pinned] });
		const [pinnedPin, milkPin] = screen.getAllByRole('button', { name: 'Pin' });
		expect(pinnedPin?.getAttribute('aria-pressed')).toBe('true');
		expect(milkPin?.getAttribute('aria-pressed')).toBe('false');
		fireEvent.click(milkPin!);
		expect(calls.onMark).toHaveBeenLastCalledWith(milk, { pinned: true });
		fireEvent.click(pinnedPin!);
		expect(calls.onMark).toHaveBeenLastCalledWith(pinned, { pinned: undefined });
	});

	it('colour it from the palette, the colour it has pressed, and take it away', () => {
		const yellow = card('1', { body: 'Milk\n', frontmatter: 'color: yellow\n' });
		const calls = renderPad({ notes: [yellow] });
		fireEvent.click(screen.getByRole('button', { name: 'Color' }));
		const colours = screen.getByRole('group', { name: 'Color' });
		expect(
			within(colours)
				.getAllByRole('button')
				.map((button) => button.textContent)
		).toEqual([
			'No color',
			'Red',
			'Orange',
			'Yellow',
			'Green',
			'Teal',
			'Blue',
			'Purple',
			'Pink',
		]);
		expect(
			within(colours).getByRole('button', { name: 'Yellow' }).getAttribute('aria-pressed')
		).toBe('true');
		fireEvent.click(within(colours).getByRole('button', { name: 'Blue' }));
		expect(calls.onMark).toHaveBeenLastCalledWith(yellow, { color: 'blue' });

		fireEvent.click(screen.getByRole('button', { name: 'Color' }));
		fireEvent.click(screen.getByRole('button', { name: 'No color' }));
		expect(calls.onMark).toHaveBeenLastCalledWith(yellow, { color: undefined });
	});

	it('make it a note in a notebook, or delete it, from its ⋯', () => {
		const calls = renderPad({ notes: [milk] });
		fireEvent.click(screen.getByRole('button', { name: 'Options for “Milk”' }));
		fireEvent.click(screen.getByRole('button', { name: 'Move to notebook' }));
		expect(calls.onMove).toHaveBeenCalledWith(milk);

		fireEvent.click(screen.getByRole('button', { name: 'Options for “Milk”' }));
		fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
		expect(calls.onDelete).toHaveBeenCalledWith(milk);
	});

	it('offer no move while something else is being moved', () => {
		renderPad({ notes: [milk], onMove: undefined });
		fireEvent.click(screen.getByRole('button', { name: 'Options for “Milk”' }));
		expect(screen.queryByRole('button', { name: 'Move to notebook' })).toBeNull();
		expect(screen.getByRole('button', { name: 'Delete' })).toBeDefined();
	});
});

describe('the box to take a note in', () => {
	it('is one line that begins a note when pressed', () => {
		const calls = renderPad();
		fireEvent.click(screen.getByRole('button', { name: 'Take a note…' }));
		expect(calls.onTake).toHaveBeenCalledOnce();
	});

	it('holds the editor in place of the line while a note is taken', () => {
		renderPad({ editor: <textarea aria-label="Body" /> });
		expect(screen.queryByRole('button', { name: 'Take a note…' })).toBeNull();
		expect(screen.getByRole('textbox', { name: 'Body' })).toBeDefined();
	});

	it('closes on Escape, and on a press outside it, but not on one inside', () => {
		const calls = renderPad({
			notes: [milk],
			editor: <textarea aria-label="Body" />,
		});
		const body = screen.getByRole('textbox', { name: 'Body' });
		fireEvent.pointerDown(body);
		expect(calls.onCloseTake).not.toHaveBeenCalled();
		fireEvent.keyDown(body, { key: 'Escape' });
		expect(calls.onCloseTake).toHaveBeenCalledOnce();
		fireEvent.pointerDown(screen.getByRole('button', { name: /^Milk/ }));
		expect(calls.onCloseTake).toHaveBeenCalledTimes(2);
	});

	it('stays open for a press on a toast, whose Undo is the note’s own', () => {
		render(<Toast message="Unchecked 2 items." tone="success" onDismiss={vi.fn()} />);
		const calls = renderPad({ editor: <textarea aria-label="Body" /> });
		fireEvent.pointerDown(screen.getByText('Unchecked 2 items.'));
		expect(calls.onCloseTake).not.toHaveBeenCalled();
	});

	it('stays open for an Escape a panel of its toolbar answered', () => {
		// As the toolbar's panels hear it: first, on the document (`useDismiss`).
		const claim = (event: KeyboardEvent) => {
			event.preventDefault();
		};
		document.addEventListener('keydown', claim, true);
		try {
			const calls = renderPad({ editor: <button type="button">Bold</button> });
			fireEvent.keyDown(screen.getByRole('button', { name: 'Bold' }), { key: 'Escape' });
			expect(calls.onCloseTake).not.toHaveBeenCalled();
		} finally {
			document.removeEventListener('keydown', claim, true);
		}
	});

	it('closes on an Escape the text answered, which is the user leaving it', () => {
		const calls = renderPad({
			editor: (
				<div
					className="ProseMirror"
					role="textbox"
					tabIndex={0}
					aria-label="Text"
					onKeyDown={(event) => {
						event.preventDefault();
					}}
				/>
			),
		});
		fireEvent.keyDown(screen.getByRole('textbox', { name: 'Text' }), { key: 'Escape' });
		expect(calls.onCloseTake).toHaveBeenCalledOnce();
	});
});

describe('a card open in a dialog', () => {
	const renderModal = () => {
		const onClose = vi.fn();
		render(
			<ScratchModal id="1" color="green" onClose={onClose}>
				<button type="button">Inside</button>
			</ScratchModal>
		);
		return onClose;
	};

	it('is a dialog with the focus, in the card’s colour', () => {
		renderModal();
		const dialog = screen.getByRole('dialog', { name: 'Scratch note' });
		expect(document.activeElement).toBe(dialog);
		expect(dialog.dataset.color).toBe('green');
	});

	it('closes on Escape and on a press beside it, not on one in it', () => {
		const onClose = renderModal();
		fireEvent.pointerDown(screen.getByRole('button', { name: 'Inside' }));
		expect(onClose).not.toHaveBeenCalled();
		fireEvent.pointerDown(document.querySelector('.scratch-backdrop')!);
		expect(onClose).toHaveBeenCalledOnce();
		fireEvent.keyDown(screen.getByRole('button', { name: 'Inside' }), { key: 'Escape' });
		expect(onClose).toHaveBeenCalledTimes(2);
	});

	it('closes on Escape from a toast over it, and once nothing has the focus', () => {
		const onClose = renderModal();
		render(
			<div className="toast-stack">
				<Toast message="Unchecked 2 items." tone="success" onDismiss={vi.fn()} />
			</div>
		);
		fireEvent.keyDown(screen.getByRole('button', { name: 'Dismiss' }), { key: 'Escape' });
		expect(onClose).toHaveBeenCalledOnce();
		fireEvent.keyDown(document.body, { key: 'Escape' });
		expect(onClose).toHaveBeenCalledTimes(2);
	});

	it('leaves an Escape to the dialog asked for over it', () => {
		const onClose = renderModal();
		render(<div role="dialog" aria-modal="true" aria-label="Over it" />);
		fireEvent.keyDown(document.body, { key: 'Escape' });
		expect(onClose).not.toHaveBeenCalled();
	});

	it('takes a toast away as it is pressed in, and keeps the focus from the toast', () => {
		renderModal();
		const onDismiss = vi.fn();
		render(<Toast message="Unchecked 2 items." tone="success" onDismiss={onDismiss} />);
		expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Dismiss' }))).toBe(false);
		expect(onDismiss).not.toHaveBeenCalled();
		fireEvent.pointerDown(screen.getByRole('button', { name: 'Inside' }));
		expect(onDismiss).toHaveBeenCalledOnce();
	});
});
