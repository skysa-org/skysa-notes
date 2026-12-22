import { editorViewCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { splitListItemCommand } from '@milkdown/kit/preset/commonmark';
import { undo as undoStep } from '@milkdown/kit/prose/history';
import { TextSelection } from '@milkdown/kit/prose/state';
import { callCommand } from '@milkdown/kit/utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { adoptBody, currentMarkdown } from '../src/editor/rich/adopt.js';
import type { TasksReset } from '../src/editor/rich/taskReset.js';
import { destroyRichEditors, mountRich } from './support/editor.js';

const mount = async (body: string) => {
	const resets: TasksReset[] = [];
	const onUserEdit = vi.fn();
	const { editor, root } = await mountRich({
		body,
		onUserEdit,
		onTasksReset: (reset) => {
			resets.push(reset);
		},
	});
	const withCtx = <T>(action: (ctx: Ctx) => T): T => editor.action(action);
	const buttons = () => [
		...root.querySelectorAll<HTMLButtonElement>('button[aria-label="Uncheck all"]'),
	];
	return {
		editor,
		root,
		resets,
		onUserEdit,
		buttons,
		markdown: () => withCtx(currentMarkdown),
		press: () => {
			const [button] = buttons();
			if (button === undefined) throw new Error('no button');
			button.click();
		},
		withCtx,
		select: (from: string, to = from) => {
			withCtx((ctx) => {
				const view = ctx.get(editorViewCtx);
				const { doc } = view.state;
				view.dispatch(
					view.state.tr.setSelection(
						TextSelection.create(doc, startOf(ctx, from), startOf(ctx, to) + to.length)
					)
				);
			});
		},
	};
};

const startOf = (ctx: Ctx, word: string): number => {
	const at = { current: -1 };
	ctx.get(editorViewCtx).state.doc.descendants((node, pos) => {
		const index = node.text?.indexOf(word) ?? -1;
		if (at.current < 0 && index >= 0) at.current = pos + index;
		return true;
	});
	if (at.current < 0) throw new Error(`no "${word}" in the document`);
	return at.current;
};

afterEach(async () => {
	await destroyRichEditors();
	document.body.replaceChildren();
});

describe('where the button is', () => {
	it('is over the checklist the cursor is in, while something in it is ticked', async () => {
		const { root, buttons, select } = await mount('before\n\n- [ ] one\n- [x] two\n\nafter\n');
		select('before');
		expect(buttons()).toHaveLength(0);

		select('one');
		expect(buttons()).toHaveLength(1);
		expect(buttons()[0]?.closest('ul')).toBe(root.querySelector('ul'));

		select('after');
		expect(buttons()).toHaveLength(0);
	});

	it('is there when a selection only reaches into the list', async () => {
		const { buttons, select } = await mount('before\n\n- [ ] one\n- [x] two\n');
		select('before', 'one');
		expect(buttons()).toHaveLength(1);
	});

	it('is over each checklist a selection crosses', async () => {
		const { buttons, select } = await mount('- [x] one\n\nbetween\n\n- [x] two\n');
		select('one', 'two');
		expect(buttons()).toHaveLength(2);
	});

	it.each(['- [ ] one\n- [ ] two\n', '- one\n- two\n'])(
		'is not there with nothing ticked: %j',
		async (body) => {
			const { buttons, select } = await mount(body);
			select('one');
			expect(buttons()).toHaveLength(0);
		}
	);

	it('comes and goes with the last tick', async () => {
		const { root, buttons, press, select } = await mount('- [ ] one\n');
		select('one');
		const tick = () =>
			root
				.querySelector('.task-checkbox')
				?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		tick();
		expect(buttons()).toHaveLength(1);
		press();
		expect(buttons()).toHaveLength(0);
	});

	it('changes nothing in the note by being shown', async () => {
		const { onUserEdit, markdown, select } = await mount('- [x] one\n');
		select('one');
		expect(onUserEdit).not.toHaveBeenCalled();
		expect(markdown()).toBe('- [x] one\n');
	});
});

describe('unticking the checklist', () => {
	it('unticks every item where it stands, as an edit', async () => {
		const { markdown, onUserEdit, press, resets, select, buttons } = await mount(
			'- [ ] one\n- [x] two\n- [x] three\n'
		);
		select('one');
		press();
		expect(markdown()).toBe('- [ ] one\n- [ ] two\n- [ ] three\n');
		expect(onUserEdit).toHaveBeenLastCalledWith('- [ ] one\n- [ ] two\n- [ ] three\n');
		expect(resets.map(({ count }) => count)).toEqual([2]);
		expect(buttons()).toHaveLength(0);
	});

	it('reaches the whole checklist from an item nested in it', async () => {
		const { markdown, press, select } = await mount(
			'- [x] one\n  - [x] two\n  - [ ] three\n- [x] four\n'
		);
		select('three');
		press();
		expect(markdown()).toBe('- [ ] one\n  - [ ] two\n  - [ ] three\n- [ ] four\n');
	});

	it('leaves another checklist alone, under the next bullet or further down', async () => {
		const { markdown, press, select } = await mount(
			'- plain\n  - [x] one\n- other\n  - [x] two\n\nbetween\n\n1. [x] three\n'
		);
		select('one');
		press();
		expect(markdown()).toBe(
			'- plain\n  - [ ] one\n- other\n  - [x] two\n\nbetween\n\n1. [x] three\n'
		);
	});

	it('is on the keyboard, and not in the way of Tab', async () => {
		const { buttons, markdown, resets, select, withCtx } = await mount('- [x] one\n');
		select('one');
		expect(buttons()[0]?.tabIndex).toBe(-1);
		withCtx((ctx) =>
			ctx.get(editorViewCtx).dom.dispatchEvent(
				new KeyboardEvent('keydown', {
					key: 'Enter',
					ctrlKey: true,
					shiftKey: true,
					bubbles: true,
					cancelable: true,
				})
			)
		);
		expect(markdown()).toBe('- [ ] one\n');
		expect(resets).toHaveLength(1);
	});

	it('is one undo step', async () => {
		const { markdown, press, select, withCtx } = await mount('- [x] one\n- [x] two\n');
		select('one');
		press();
		withCtx((ctx) => {
			const view = ctx.get(editorViewCtx);
			undoStep(view.state, view.dispatch.bind(view));
		});
		expect(markdown()).toBe('- [x] one\n- [x] two\n');
	});
});

describe('taking it back', () => {
	it('ticks again only the items it unticked', async () => {
		const { markdown, press, resets, select } = await mount(
			'- [ ] one\n- [x] two\n  - [x] three\n  - [ ] four\n'
		);
		const before = markdown();
		select('one');
		press();
		expect(resets[0]?.undo()).toBe(true);
		expect(markdown()).toBe(before);
	});

	it('keeps what was typed since', async () => {
		const { markdown, press, resets, select, withCtx } = await mount(
			'before\n\n- [ ] one\n- [x] two\n'
		);
		select('one');
		press();
		withCtx((ctx) => {
			const view = ctx.get(editorViewCtx);
			view.dispatch(view.state.tr.insertText('well ', startOf(ctx, 'before')));
			view.dispatch(view.state.tr.insertText('and ', startOf(ctx, 'two')));
		});
		expect(resets[0]?.undo()).toBe(true);
		expect(markdown()).toBe('well before\n\n- [ ] one\n- [x] and two\n');
	});

	it('does not tick the neighbour of an item deleted since', async () => {
		const { markdown, press, resets, select, withCtx } = await mount(
			'- [x] one\n- [ ] two\n- [x] three\n'
		);
		select('one');
		press();
		withCtx((ctx) => {
			const view = ctx.get(editorViewCtx);
			const $in = view.state.doc.resolve(startOf(ctx, 'one'));
			view.dispatch(view.state.tr.delete($in.before(-1), $in.after(-1)));
		});
		expect(resets[0]?.undo()).toBe(false);
		expect(markdown()).toBe('- [ ] two\n- [x] three\n');
	});

	it('follows the words of an item split at its start', async () => {
		const { markdown, press, resets, select, withCtx } = await mount('- [x] one\n- [x] two\n');
		select('one');
		press();
		withCtx((ctx) => {
			const view = ctx.get(editorViewCtx);
			const at = TextSelection.create(view.state.doc, startOf(ctx, 'two'));
			view.dispatch(view.state.tr.setSelection(at));
			callCommand(splitListItemCommand.key)(ctx);
		});
		expect(resets[0]?.undo()).toBe(true);
		expect(markdown()).toBe('- [x] one\n- [ ] <br />\n- [x] two\n');
	});

	it('says so when a pull has replaced the body', async () => {
		const { markdown, press, resets, select, withCtx } = await mount('- [x] one\n');
		select('one');
		press();
		withCtx((ctx) => adoptBody(ctx, '- [ ] from elsewhere\n'));
		expect(resets[0]?.undo()).toBe(false);
		expect(markdown()).toBe('- [ ] from elsewhere\n');
	});

	it('says so when the editor has closed', async () => {
		const { press, resets, select } = await mount('- [x] one\n');
		select('one');
		press();
		await destroyRichEditors();
		expect(resets[0]?.undo()).toBe(false);
	});
});
