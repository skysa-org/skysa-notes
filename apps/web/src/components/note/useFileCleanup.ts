import { linkedFiles } from '@skysa/core';
import { basename } from '@skysa/storage';
import { useCallback, useRef } from 'react';

import { useHeld } from '../../hooks/useHeld.js';
import { useLastDrawn } from '../../hooks/useLastDrawn.js';
import { useDb } from '../../store/database.js';
import { type NoteRecord, noteRef } from '../../store/db.js';
import { type FileCleanup, fileCleanupFor } from '../../store/fileCleanup.js';
import { namesFile } from '../../store/fileLinks.js';

/**
 * What a visit to a note may have taken out of it, handed to the cleanup as the
 * note is left (`store/fileCleanup.ts`): the files it linked when it was
 * opened, and the ones put in it since — a picture pasted and deleted again is
 * the commonest file nothing links — less any the note still names as it is
 * left. Nothing, for a visit with no edit in it.
 *
 * As it is left: as last typed — saved or not, since autosave waits — or, where
 * a pull has replaced the body since (`bodyOrigin`), as that too. A note
 * edited and then deleted still names its files, and keeps them: a note's
 * delete can be undone, and deleting one deletes none of its files.
 *
 * A visit is the note open under one `noteRef`: another note, the note moved
 * to another source, or the view gone, and it is left. Its links are read as
 * the note was when it was opened, against where it was then; the cleanup
 * reads every note as it is when the time is up.
 */

interface Visit {
	ref: string;
	/** The body as the user last left it, and the pull it was typed over. */
	typed?: { body: string; origin: string };
	added: readonly string[];
}

const NO_VISIT = (): void => undefined;

export interface FileCleanupVisit {
	/** The user edited the note's body to `body`, over the pull `origin` (`bodyOrigin`). */
	readonly edited: (body: string, origin: string) => void;
	/** A file was put in the note, at `path` from the root of its source. */
	readonly added: (path: string) => void;
}

export const useFileCleanup = (
	note: NoteRecord | undefined,
	/** The database's own unless a test gives another (`fileCleanupFor`). */
	given?: FileCleanup
): FileCleanupVisit => {
	const db = useDb();
	const cleanup = given ?? fileCleanupFor(db);
	const ref = note === undefined ? undefined : noteRef(note);
	const latest = useLastDrawn(note);
	const visit = useRef<Visit | undefined>(undefined);

	const visitNote = useCallback(() => {
		const opened = latest.current;
		if (ref === undefined || opened === undefined) return NO_VISIT;
		cleanup.opened(ref);
		const before = linkedFiles(opened.body, opened.path);
		visit.current = { ref, added: [] };
		return () => {
			const ended = visit.current?.ref === ref ? visit.current : undefined;
			visit.current = undefined;
			const typed = ended?.typed;
			if (ended === undefined || typed === undefined) {
				cleanup.left(ref, opened.connectionId, []);
				return;
			}
			const now = latest.current;
			const pulled = now !== undefined && (now.bodyOrigin ?? '') !== typed.origin;
			const bodies = pulled ? [typed.body, now.body] : [typed.body];
			const gone = [...new Set([...before, ...ended.added])].filter(
				(path) => !bodies.some((body) => namesFile(body, basename(path)))
			);
			cleanup.left(ref, opened.connectionId, gone);
		};
	}, [ref, cleanup, latest]);
	useHeld(ref === undefined ? undefined : visitNote);

	const edited = useCallback((body: string, origin: string) => {
		if (visit.current !== undefined)
			visit.current = { ...visit.current, typed: { body, origin } };
	}, []);
	const added = useCallback((path: string) => {
		if (visit.current !== undefined)
			visit.current = { ...visit.current, added: [...visit.current.added, path] };
	}, []);
	return { edited, added };
};
