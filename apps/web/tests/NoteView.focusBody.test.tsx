import { SCRATCHPAD_FOLDER } from '@skysa/core';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { CommandsProvider } from '../src/commands/context.js';
import { NoteView } from '../src/components/note/NoteView.js';
import { useNote } from '../src/store/hooks.js';
import { createNote } from '../src/store/notes.js';
import { freshDatabase } from './support/db.js';
import { render } from './support/notices.js';

const Harness = ({ id, focusBody }: { id: string; focusBody: boolean }) => {
	const note = useNote(id);
	return (
		<NoteView
			note={note}
			onDeleted={() => undefined}
			scratch={{ onClose: () => undefined, onMove: undefined, focusBody }}
		/>
	);
};

const showScratch = async (focusBody: boolean) => {
	const own = freshDatabase();
	const note = await createNote(own, {
		title: 'Card',
		body: 'body\n',
		folderPath: SCRATCHPAD_FOLDER,
	});
	render(
		<CommandsProvider>
			<Harness id={note.id} focusBody={focusBody} />
		</CommandsProvider>,
		{ db: own }
	);
	await screen.findByDisplayValue('Card');
	return waitFor(() => {
		const editor = document.querySelector<HTMLElement>('.ProseMirror');
		expect(editor).not.toBeNull();
		return editor as HTMLElement;
	});
};

afterEach(() => {
	cleanup();
	document.body.replaceChildren();
});

describe('a scratch note asked to take the caret as it opens', () => {
	it('puts it in the rich editor once the editor is built', async () => {
		const editor = await showScratch(true);
		await waitFor(() => {
			expect(document.activeElement).toBe(editor);
		});
	});

	it('never takes it from a field the user got to first', async () => {
		const field = document.createElement('input');
		document.body.append(field);
		field.focus();
		const editor = await showScratch(true);
		expect(editor).not.toBeNull();
		expect(document.activeElement).toBe(field);
	});
});
