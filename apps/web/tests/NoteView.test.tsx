import { EditorView } from '@codemirror/view';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CommandsProvider, useShortcuts } from '../src/commands/context.js';
import { NoteView } from '../src/components/note/NoteView.js';
import { ShellTo } from '../src/components/shell/context.js';
import { db, noteRef } from '../src/store/db.js';
import { fileCleanup } from '../src/store/fileCleanup.js';
import { useNote } from '../src/store/hooks.js';
import { createLiveEdits } from '../src/store/liveEdits.js';
import { createNote, getNote, importNoteFile } from '../src/store/notes.js';
import { setDefaultEditorMode } from '../src/store/prefs.js';
import { noteById, updateNote } from './noteRows.js';
import { render } from './support/notices.js';

/**
 * The mode toggle, over the real editors. Which mode a note is in is a local
 * preference, so switching it must never touch the note's content or mark it as
 * having unsaved changes.
 */

/**
 * Mirrors the route: the note comes from a live query, not from local state,
 * and the shell is what listens for chords. `NoteView` declares the mode toggle
 * as a command rather than listening for the key itself, so the provider and
 * `useShortcuts` have to be around it — which is the real arrangement, not a
 * convenience for the test.
 */
const Harness = ({ id }: { id: string }) => {
	const note = useNote(id);
	useShortcuts();
	return (
		<>
			<NoteView note={note} onDeleted={() => undefined} />
		</>
	);
};

const show = (id: string) =>
	render(
		<CommandsProvider>
			<Harness id={id} />
		</CommandsProvider>
	);

const openNote = async (body = '# A note\n\nWith a body.\n') => {
	const note = await createNote(db, { title: 'A note', body });
	show(note.id);
	await screen.findByDisplayValue('A note');
	return note;
};

const richSurface = () => document.querySelector('.ProseMirror');

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe('NoteView mode toggle', () => {
	it('opens a note in rich text', async () => {
		await openNote();

		await waitFor(() => {
			expect(richSurface()).not.toBeNull();
		});
		expect(screen.getByRole('button', { name: 'Rich text' }).getAttribute('aria-pressed')).toBe(
			'true'
		);
		expect(screen.getByRole('button', { name: 'Markdown' }).getAttribute('aria-pressed')).toBe(
			'false'
		);
	});

	it('does nothing when the tab already in use is pressed', async () => {
		const user = userEvent.setup();
		await openNote();
		await waitFor(() => {
			expect(richSurface()).not.toBeNull();
		});

		await user.click(screen.getByRole('button', { name: 'Rich text' }));

		expect(richSurface()).not.toBeNull();
		expect(screen.queryByTestId('raw-editor')).toBeNull();
	});

	it('switches to markdown when its tab is pressed', async () => {
		const user = userEvent.setup();
		await openNote();
		await waitFor(() => {
			expect(richSurface()).not.toBeNull();
		});

		await user.click(screen.getByRole('button', { name: 'Markdown' }));

		expect(await screen.findByTestId('raw-editor')).toBeDefined();
		expect(richSurface()).toBeNull();
		expect(screen.getByRole('button', { name: 'Markdown' }).getAttribute('aria-pressed')).toBe(
			'true'
		);
	});

	it('remembers the mode for that note', async () => {
		const user = userEvent.setup();
		const note = await openNote();

		await user.click(await screen.findByRole('button', { name: 'Markdown' }));
		await screen.findByTestId('raw-editor');

		await waitFor(async () => {
			expect((await noteById(db, note.id))?.editorMode).toBe('raw');
		});
	});

	it('does not mark the note as changed just for being looked at differently', async () => {
		const user = userEvent.setup();
		const note = await openNote();
		await updateNote(db, note.id, { dirty: 0 });

		await user.click(await screen.findByRole('button', { name: 'Markdown' }));
		await screen.findByTestId('raw-editor');

		const stored = await noteById(db, note.id);
		expect(stored?.dirty).toBe(0);
		expect(stored?.body).toBe(note.body);
		expect(stored?.contentHash).toBe(note.contentHash);
	});

	it('toggles on Ctrl+E', async () => {
		const user = userEvent.setup();
		await openNote();
		await waitFor(() => {
			expect(richSurface()).not.toBeNull();
		});

		await user.keyboard('{Control>}e{/Control}');

		expect(await screen.findByTestId('raw-editor')).toBeDefined();

		await user.keyboard('{Control>}e{/Control}');

		await waitFor(() => {
			expect(richSurface()).not.toBeNull();
		});
	});

	it('follows the default preference for a note that has no mode of its own', async () => {
		await setDefaultEditorMode(db, 'raw');
		await openNote();

		expect(await screen.findByTestId('raw-editor')).toBeDefined();
		expect(screen.getByRole('button', { name: 'Markdown' }).getAttribute('aria-pressed')).toBe(
			'true'
		);
	});

	it('keeps the note’s own mode over the default', async () => {
		await setDefaultEditorMode(db, 'raw');
		const note = await createNote(db, { title: 'Pinned to rich', body: 'x\n' });
		await updateNote(db, note.id, { editorMode: 'rich' });

		show(note.id);

		await waitFor(() => {
			expect(richSurface()).not.toBeNull();
		});
	});
});

/**
 * A block the YAML parser had to recover from is readable but not writable: the
 * app will not rewrite a guess back into the user's file, so a rename or a tag
 * edit reaches the app and not the file, and the next sync reads the old values
 * back over it. The note would otherwise just quietly refuse to be renamed.
 */
describe('a note whose frontmatter has a YAML error', () => {
	it('says so, rather than failing silently later', async () => {
		const note = await importNoteFile(db, {
			path: 'broken.md',
			source: '---\nid: abc\ntitle: Real\ntitle: Real\n---\n\n# Real\n',
		});
		show(note.id);

		const banner = await screen.findByRole('note');
		expect(banner.textContent).toContain('frontmatter');
		// Not a live region: it is true of the note from the moment it opens, and
		// the rich editor's own banner is the one that announces.
		expect(screen.queryByRole('status')).toBeNull();
	});

	it('says nothing about a note whose frontmatter is fine', async () => {
		const note = await importNoteFile(db, {
			path: 'fine.md',
			source: '---\nid: abc\ntitle: Real\n---\n\n# Real\n',
		});
		show(note.id);
		await screen.findByDisplayValue('Real');

		expect(screen.queryByRole('note')).toBeNull();
		expect(screen.queryByRole('status')).toBeNull();
	});
});

describe('naming an unnamed note', () => {
	it('selects the placeholder on the way in, so typing replaces it', async () => {
		// "Untitled" is not a name, and nobody clicks it to put a caret in the
		// middle of it: they click it to type the name over it.
		const user = userEvent.setup();
		const note = await createNote(db, { body: '' });
		show(note.id);

		const field = await screen.findByLabelText<HTMLInputElement>('Note title');
		await user.click(field);

		expect(field.value).toBe('Untitled');
		expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'Untitled'.length]);
		await user.keyboard('Plans');
		expect(field.value).toBe('Plans');
	});

	it('leaves a real name alone, since a click in it is a click at a place in it', async () => {
		const user = userEvent.setup();
		const note = await createNote(db, { title: 'Original', body: 'body\n' });
		show(note.id);

		const field = await screen.findByLabelText<HTMLInputElement>('Note title');
		await user.click(field);

		expect(field.selectionStart).toBe(field.selectionEnd);
	});
});

describe('what was typed, around a switch and a save', () => {
	const typeInRaw = async (text: string) => {
		const editor = await screen.findByTestId('raw-editor');
		const view = EditorView.findFromDOM(editor);
		if (view === null) throw new Error('CodeMirror did not mount');
		view.dispatch({ changes: { from: 0, insert: text } });
	};

	it('is stored as the editor switches, not seconds later', async () => {
		// The incoming editor loads from the row, so the edit has to be in it
		// first. Autosave would get there in two seconds; `waitFor` gives up
		// after one.
		const user = userEvent.setup();
		await setDefaultEditorMode(db, 'raw');
		const note = await openNote('Body.\n');
		await typeInRaw('Typed. ');

		await user.keyboard('{Control>}e{/Control}');

		await waitFor(async () => {
			expect((await getNote(db, note.id))?.body).toBe('Typed. Body.\n');
		});
	});

	it(
		'is stored under the note it was typed in when another note takes over',
		{ timeout: 10_000 },
		async () => {
			await setDefaultEditorMode(db, 'raw');
			const a = await createNote(db, { title: 'Note A', body: 'Body of A.\n' });
			const b = await createNote(db, { title: 'Note B', body: 'Body of B.\n' });
			const Two = ({ which }: { which: 0 | 1 }) => {
				const first = useNote(a.id);
				const second = useNote(b.id);
				return <NoteView note={which === 0 ? first : second} onDeleted={() => undefined} />;
			};
			const { rerender } = render(
				<CommandsProvider>
					<Two which={0} />
				</CommandsProvider>
			);
			await screen.findByDisplayValue('Note A');
			const editor = await screen.findByTestId('raw-editor');
			const view = EditorView.findFromDOM(editor);
			if (view === null) throw new Error('CodeMirror did not mount');
			view.dispatch({ changes: { from: 0, insert: 'Typed. ' }, userEvent: 'input.type' });

			rerender(
				<CommandsProvider>
					<Two which={1} />
				</CommandsProvider>
			);
			await screen.findByDisplayValue('Note B');

			await waitFor(async () => {
				expect((await getNote(db, a.id))?.body).toBe('Typed. Body of A.\n');
			});
			await new Promise<void>((resolve) => {
				setTimeout(resolve, 2600);
			});
			expect((await getNote(db, b.id))?.body).toBe('Body of B.\n');
			const shown = EditorView.findFromDOM(await screen.findByTestId('raw-editor'));
			expect(shown?.state.doc.toString()).toBe('Body of B.\n');
		}
	);

	// Waits out autosave's two seconds, so more than the default five in all.
	it('tells the list the row has it, once the row does', { timeout: 10_000 }, async () => {
		// The list shows what is typed until the row has it, and the row again
		// after (`store/liveEdits.ts`), so the save has to say when it landed.
		await setDefaultEditorMode(db, 'raw');
		const liveEdits = createLiveEdits();
		const note = await createNote(db, { title: 'A note', body: 'Body.\n' });
		const Live = () => {
			const shown = useNote(note.id);
			return <NoteView note={shown} onDeleted={() => undefined} />;
		};
		render(
			<CommandsProvider>
				<ShellTo liveEdits={liveEdits}>
					<Live />
				</ShellTo>
			</CommandsProvider>
		);
		await typeInRaw('Typed. ');
		expect(liveEdits.get(noteRef(note))?.body?.landed).toBeUndefined();

		await waitFor(
			() => {
				expect(liveEdits.get(noteRef(note))?.body?.landed).toBeTypeOf('number');
			},
			{ timeout: 4000 }
		);
	});
});

describe('abandoning a rename', () => {
	it('leaves the note alone when the user presses Escape', async () => {
		// `blur()` dispatches synchronously, so the blur handler runs against the
		// render in which the draft is still the typed value. Clearing state and
		// blurring renames the note — and the file on disk — to the very text the
		// user was throwing away.
		const user = userEvent.setup();
		const note = await createNote(db, { title: 'Original', body: 'body\n' });
		show(note.id);

		const field = await screen.findByLabelText('Note title');
		await user.clear(field);
		await user.type(field, 'Typed by mistake');
		await user.keyboard('{Escape}');

		expect(await screen.findByDisplayValue('Original')).toBeDefined();
		const after = await getNote(db, note.id);
		expect(after?.title).toBe('Original');
		expect(after?.path).toBe(note.path);
	});
});

describe('a file taken out of a note', () => {
	it('is handed to the cleanup when the note is left', async () => {
		const left = vi.spyOn(fileCleanup, 'left').mockImplementation(() => undefined);
		await setDefaultEditorMode(db, 'raw');
		const note = await openNote('![a](a.png)\n\nText.\n');
		const editor = await screen.findByTestId('raw-editor');
		const view = EditorView.findFromDOM(editor);
		if (view === null) throw new Error('CodeMirror did not mount');

		view.dispatch({ changes: { from: 0, to: '![a](a.png)\n\n'.length } });
		cleanup();

		expect(left).toHaveBeenCalledWith(noteRef(note), note.connectionId, ['a.png']);
	});
});
