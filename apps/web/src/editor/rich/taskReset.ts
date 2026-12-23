import { keydownHandler } from '@milkdown/kit/prose/keymap';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { type EditorState, Plugin, PluginKey, type Transaction } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView } from '@milkdown/kit/prose/view';
import { cell } from '@skysa/storage';

import { t } from '../../i18n/t.js';
import { el } from '../shared/dom.js';
import { ancestor, isTask, LISTS } from './lists.js';
import { barButton } from './nodeBar.js';
import { LIST_ITEM_NODE } from './schema.js';
import { pressWithoutKeyboard, TASK_TOGGLE } from './tasks.js';

/** A checklist unticked by its button. */
export interface TasksReset {
	/** How many items were unticked. */
	readonly count: number;
	/** Tick those same items again, wherever they are now; `false` if any could not be found. */
	readonly undo: () => boolean;
}

interface ResetState {
	readonly buttons: DecorationSet;
	readonly untickedWords: readonly number[];
}

interface Placed {
	readonly node: ProseNode;
	readonly pos: number;
}

const resetKey = new PluginKey<ResetState>('skysa-task-reset');

const isChecklist = (node: ProseNode): boolean =>
	LISTS.includes(node.type.name) && node.children.some(isTask);

const isTickedTask = (node: ProseNode): boolean =>
	node.type.name === LIST_ITEM_NODE && node.attrs.checked === true;

const outermostChecklistsSelected = ({ doc, selection }: EditorState): readonly Placed[] => {
	const found = cell<readonly Placed[]>([]);
	selection.ranges.forEach(({ $from, $to }) => {
		doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
			if (!isChecklist(node)) return true;
			if (!found.current.some((list) => list.pos === pos))
				found.current = [...found.current, { node, pos }];
			return false;
		});
	});
	return found.current;
};

const tickedIn = (list: Placed): readonly number[] => {
	const found = cell<readonly number[]>([]);
	list.node.descendants((node, offset) => {
		if (isTickedTask(node)) found.current = [...found.current, list.pos + 1 + offset];
		return true;
	});
	return found.current;
};

const setTicks = (state: EditorState, items: readonly number[], checked: boolean): Transaction =>
	items
		.reduce(
			(tr, pos) =>
				tr.setNodeMarkup(pos, undefined, { ...tr.doc.nodeAt(pos)?.attrs, checked }),
			state.tr
		)
		.setMeta(TASK_TOGGLE, true);

const FIRST_WORDS = 2;

const itemHolding = (doc: ProseNode, pos: number): number | undefined => {
	const item = ancestor(doc.resolve(pos), [LIST_ITEM_NODE]);
	return item !== null && isTask(item.node) ? item.pos : undefined;
};

const tickAgain = (view: EditorView, count: number): boolean => {
	if (view.isDestroyed) return false;
	const { state } = view;
	const items = (resetKey.getState(state)?.untickedWords ?? [])
		.map((pos) => itemHolding(state.doc, pos))
		.filter((pos) => pos !== undefined);
	const tr = setTicks(state, items, true);
	if (!tr.doc.eq(state.doc)) view.dispatch(tr);
	return items.length === count;
};

const untick = (
	view: EditorView,
	lists: readonly Placed[],
	onReset: (reset: TasksReset) => void
): boolean => {
	const items = lists.flatMap(tickedIn);
	const count = items.length;
	if (count === 0) return false;
	view.dispatch(
		setTicks(view.state, items, false).setMeta(
			resetKey,
			items.map((pos) => pos + FIRST_WORDS)
		)
	);
	onReset({ count, undo: () => tickAgain(view, count) });
	return true;
};

const resetButton =
	(onReset: (reset: TasksReset) => void) =>
	(view: EditorView, getPos: () => number | undefined): HTMLElement => {
		const button = barButton('reset', t('editor.task.reset.label'));
		button.setAttribute('tabindex', '-1');

		const press = (): void => {
			const inside = getPos();
			if (inside === undefined) return;
			const node = view.state.doc.nodeAt(inside - 1);
			if (node !== null && isChecklist(node))
				untick(view, [{ node, pos: inside - 1 }], onReset);
		};

		button.addEventListener('mousedown', (event) => {
			event.preventDefault();
		});
		button.addEventListener('click', press);
		pressWithoutKeyboard(view, button, press);

		return el(
			'span',
			{ class: 'task-reset', contenteditable: 'false' },
			el('span', { class: 'toolstrip' }, button)
		);
	};

const buttonsFor = (
	state: EditorState,
	draw: (view: EditorView, getPos: () => number | undefined) => HTMLElement
): DecorationSet =>
	DecorationSet.create(
		state.doc,
		outermostChecklistsSelected(state)
			.filter((list) => tickedIn(list).length > 0)
			.flatMap(({ node, pos }) => [
				Decoration.node(pos, pos + node.nodeSize, { class: 'task-list-selected' }),
				Decoration.widget(pos + 1, draw, {
					side: -1,
					key: 'task-reset',
					ignoreSelection: true,
					stopEvent: () => true,
				}),
			])
	);

const followed = (tr: Transaction, positions: readonly number[]): readonly number[] =>
	positions
		.map((pos) => tr.mapping.mapResult(pos))
		.filter((result) => !result.deletedAcross)
		.map((result) => result.pos);

/**
 * The button that unticks a whole checklist, over each one the selection
 * touches that has something ticked (docs/ARCHITECTURE.md §7, "A checklist is
 * unticked as a whole").
 */
export const taskResetPlugin = (
	onReset: (reset: TasksReset) => void = () => undefined
): Plugin<ResetState> => {
	const draw = resetButton(onReset);
	return new Plugin<ResetState>({
		key: resetKey,
		state: {
			init: (_config, state) => ({ buttons: buttonsFor(state, draw), untickedWords: [] }),
			apply: (tr, held, _before, after) => {
				if (!tr.docChanged && !tr.selectionSet) return held;
				const reset = tr.getMeta(resetKey) as readonly number[] | undefined;
				return {
					buttons: buttonsFor(after, draw),
					untickedWords: reset ?? followed(tr, held.untickedWords),
				};
			},
		},
		props: {
			decorations: (state) => resetKey.getState(state)?.buttons,
			handleKeyDown: keydownHandler({
				'Mod-Shift-Enter': (state, _dispatch, view) =>
					view !== undefined && untick(view, outermostChecklistsSelected(state), onReset),
			}),
		},
	});
};
