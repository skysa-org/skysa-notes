import { SlashProvider } from '@milkdown/kit/plugin/slash';
import { useInstance } from '@milkdown/react';
import { usePluginViewContext } from '@prosemirror-adapter/react';
import { useRef, useState } from 'react';

import { useDomEvent } from '../../hooks/useDomEvent.js';
import { useEditorSync } from '../../hooks/useEditorSync.js';
import { useOnElement } from '../../hooks/useOnElement.js';
import { t } from '../../i18n/t.js';
import { SLASH_COMMANDS } from './commands.js';
import { moveHighlight, slashItems, slashKeyAction, textBeforeCursor } from './slash.js';

/**
 * The `/` menu. `slash.ts` decides what the query matches and what a keypress
 * means; this renders that and runs the chosen command.
 *
 * Nothing here is remembered between renders except the highlight: the query is
 * read from the document every time, so the menu cannot drift out of step with
 * what the user has actually typed.
 */

export const SlashMenu = () => {
	const { view, prevState } = usePluginViewContext();
	const [loading, getEditor] = useInstance();

	const host = useRef<HTMLDivElement>(null);
	const provider = useRef<SlashProvider>(null);

	/** Paired with the query it belongs to, so a changed query resets it without an effect. */
	const [highlight, setHighlight] = useState<{ query: string; index: number }>({
		query: '',
		index: 0,
	});

	const menu = slashItems(textBeforeCursor(view), SLASH_COMMANDS);
	const query = menu?.query;
	const items = menu?.items ?? [];
	const open = menu !== undefined;
	const index = highlight.query === query ? Math.min(highlight.index, items.length - 1) : 0;

	useOnElement(
		host,
		(content) => {
			const instance = new SlashProvider({
				content,
				// The menu's own state is derived from the document on every render, so
				// a debounce here would only make the frame it is drawn in disagree
				// with the keys the user is pressing.
				debounce: 0,
				// The same rule as `open` above. Asking only whether there is a query
				// would re-show the menu after the render hid it for having nothing
				// to offer — `/nothing` would leave an empty box under the cursor.
				shouldShow: (current) =>
					slashItems(textBeforeCursor(current), SLASH_COMMANDS) !== undefined,
			});
			provider.current = instance;

			return () => {
				instance.destroy();
				instance.element.remove();
				provider.current = null;
			};
		},
		{ keys: [] }
	);

	useEditorSync(true, () => {
		if (open) provider.current?.show();
		else provider.current?.hide();
		provider.current?.update(view, prevState);
	});

	const select = (position: number) => {
		const item = items[position];
		const editor = getEditor();
		if (item === undefined || query === undefined || editor === undefined || loading) return;

		// Take the "/query" out of the document first. It is the user's own text,
		// so this is an edit like any other — the note is meant to become dirty.
		const { state } = view;
		const to = state.selection.from;
		view.dispatch(state.tr.delete(to - (query.length + 1), to));

		editor.action(item.apply);
		view.focus();
	};

	useDomEvent(
		menu === undefined ? null : view.dom,
		'keydown',
		(event) => {
			if (query === undefined) return;
			const action = slashKeyAction(event.key);
			if (action.kind === 'ignore') return;

			// The editor must not also act on these: Enter would split the
			// paragraph out from under the command about to run.
			event.preventDefault();
			event.stopPropagation();

			if (action.kind === 'move')
				setHighlight({
					query,
					index: moveHighlight(index, action.delta, items.length),
				});
			if (action.kind === 'select') select(index);
			if (action.kind === 'close') provider.current?.hide();
		},
		{ capture: true }
	);

	return (
		<div className="slash-menu" ref={host} role="listbox" aria-label={t('editor.slashMenu')}>
			{items.map((item, position) => (
				<button
					type="button"
					key={item.id}
					className={position === index ? 'slash-item selected' : 'slash-item'}
					role="option"
					aria-selected={position === index}
					// The editor keeps focus, so this has to happen before the
					// browser moves it and collapses the selection.
					onMouseDown={(event) => {
						event.preventDefault();
						select(position);
					}}
					onMouseEnter={() => {
						setHighlight({ query: query ?? '', index: position });
					}}
				>
					{item.label}
				</button>
			))}
		</div>
	);
};
