import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { CommandsProvider } from '../src/commands/context.js';
import { NoteView } from '../src/components/note/NoteView.js';
import { whatIsLost } from '../src/editor/rich/adopt.js';
import { HomeToasts } from '../src/routes/-home/HomeToasts.js';
import { db } from '../src/store/db.js';
import { useNote } from '../src/store/hooks.js';
import { createNote } from '../src/store/notes.js';
import { render } from './support/notices.js';

vi.mock('../src/editor/rich/adopt.js', { spy: true });

const editorOpened = () =>
	waitFor(() => {
		expect(whatIsLost).toHaveBeenCalled();
	});

const nothing = () => undefined;

const Harness = ({ id }: { id: string }) => (
	<>
		<NoteView note={useNote(id)} onDeleted={nothing} />
		<HomeToasts
			deleted={null}
			undoDelete={nothing}
			dismissDeleted={nothing}
			undoFailed={null}
			connectNotice={undefined}
			dismissConnect={nothing}
		/>
	</>
);

afterEach(() => {
	cleanup();
	vi.mocked(whatIsLost).mockClear();
	document.body.replaceChildren();
});

it('offers the way back in a toast, which ticks the items again', async () => {
	const note = await createNote(db, { title: 'Day', body: '- [x] one\n- [x] two\n' });
	render(
		<CommandsProvider>
			<Harness id={note.id} />
		</CommandsProvider>
	);

	await editorOpened();
	fireEvent.click(await screen.findByRole('button', { name: 'Uncheck all' }));
	await screen.findByText('Unchecked 2 items.');
	expect(screen.queryAllByRole('checkbox', { name: 'Done' })).toHaveLength(0);

	fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
	await waitFor(() => {
		expect(screen.getAllByRole('checkbox', { name: 'Done' })).toHaveLength(2);
	});
	expect(screen.queryByText('Unchecked 2 items.')).toBeNull();
});

it('takes the offer away as the note is switched to Markdown', async () => {
	const note = await createNote(db, { title: 'Day', body: '- [x] one\n' });
	render(
		<CommandsProvider>
			<Harness id={note.id} />
		</CommandsProvider>
	);
	await editorOpened();
	fireEvent.click(await screen.findByRole('button', { name: 'Uncheck all' }));
	await screen.findByText('Unchecked 1 item.');

	fireEvent.click(screen.getByRole('button', { name: 'Markdown' }));

	await waitFor(() => {
		expect(screen.queryByText('Unchecked 1 item.')).toBeNull();
	});
});
