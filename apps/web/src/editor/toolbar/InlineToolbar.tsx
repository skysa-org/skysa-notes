import { TooltipProvider } from '@milkdown/kit/plugin/tooltip';
import { NodeSelection, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { useInstance } from '@milkdown/react';
import { usePluginViewContext } from '@prosemirror-adapter/react';
import { useRef } from 'react';

import { COARSE_POINTER, mediaMatches } from '../../components/ui/layout.js';
import { useEditorSync } from '../../hooks/useEditorSync.js';
import { useOnElement } from '../../hooks/useOnElement.js';
import { t } from '../../i18n/t.js';
import { codeBlockAround } from '../features/code/codeTools.js';
import { INLINE_COMMANDS } from '../rich/commands.js';
import { onPress } from '../shared/press.js';

/**
 * Formatting for the current selection, shown where the selection is.
 *
 * Only marks the markdown can hold, so there is nothing here that would be lost
 * on the way to the file.
 *
 * Named apart from the bar across the top of the editor (`FormatToolbar`),
 * which is also a toolbar and also formats: two of them answering to
 * "Formatting" would leave a screen reader with no way to say which one it had
 * reached.
 */

/** How long a selection has to settle before the bubble moves to it. */
const TOOLTIP_DEBOUNCE_MS = 20;
/** Between the bubble and the selection. */
const TOOLTIP_GAP_PX = 8;

/**
 * When the toolbar is worth showing.
 *
 * The first rules are this app's. A touch screen has a menu of its own for a
 * selection — copy, look up, share — drawn by the system over the words, and
 * this one came up beside it, the two crowding the selection; the formatting
 * there is the bar under the note (`Format`). Asked each time, not once, so a
 * tablet given a keyboard and a trackpad gets it back. And a code block holds
 * no marks, so selecting a few words of a code sample brings up nothing that
 * could be pressed — the bar across the top greys those buttons for the same
 * reason, and one that floats over the words has no way to say "not here"
 * except by not appearing.
 *
 * The rest is Milkdown's own answer, restated rather than extended, because a
 * `shouldShow` passed to the provider *replaces* its predicate instead of
 * adding to it. Each line of it is a case this toolbar would otherwise appear
 * for: a caret that has selected nothing, an empty block the cursor happens to
 * be in, a note being read rather than edited, and a click that took focus
 * somewhere else entirely — anywhere but into the toolbar itself, where focus
 * belongs while one of its own buttons is being pressed.
 */
export const shouldShowInlineToolbar =
	(content: HTMLElement) =>
	(view: EditorView): boolean => {
		const { state } = view;
		const { selection } = state;

		if (mediaMatches(COARSE_POINTER)) return false;
		if (codeBlockAround(state) !== null) return false;
		// A picture, a file or a secret selected whole holds no text to format,
		// and a mark over it changes nothing a reader sees (#187). A file's chip
		// and a secret have a bar of their own.
		if (
			selection instanceof NodeSelection &&
			(selection.node.isInline || selection.node.isAtom)
		)
			return false;

		if (!view.editable) return false;
		if (!view.hasFocus() && !content.contains(document.activeElement)) return false;
		if (selection.empty) return false;
		return (
			state.doc.textBetween(selection.from, selection.to).length > 0 ||
			!(selection instanceof TextSelection)
		);
	};

export const InlineToolbar = () => {
	const { view, prevState } = usePluginViewContext();
	const [loading, getEditor] = useInstance();

	const host = useRef<HTMLDivElement>(null);
	const provider = useRef<TooltipProvider>(null);

	useOnElement(
		host,
		(content) => {
			const instance = new TooltipProvider({
				content,
				debounce: TOOLTIP_DEBOUNCE_MS,
				offset: TOOLTIP_GAP_PX,
				shouldShow: shouldShowInlineToolbar(content),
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
		provider.current?.update(view, prevState);
	});

	return (
		<div
			className="inline-toolbar"
			ref={host}
			role="toolbar"
			aria-label={t('editor.selectionToolbar')}
		>
			{INLINE_COMMANDS.map((command) => (
				<button
					type="button"
					key={command.id}
					className="toolbar-button"
					title={command.label}
					aria-label={command.label}
					{...onPress(() => {
						const editor = getEditor();
						if (editor === undefined || loading) return;
						editor.action(command.apply);
					})}
				>
					{command.label}
				</button>
			))}
		</div>
	);
};
