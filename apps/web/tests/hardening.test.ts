import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

const LEFT: Readonly<Record<string, number>> = {
	'components/account/AccountPanel.tsx': 1,
	'components/account/useAsked.ts': 1,
	'components/passwords/PasswordItem.tsx': 2,
	'components/scratchpad/Scratchpad.tsx': 1,
	'components/scratchpad/useScratchpad.ts': 2,
	'components/secrets/UnlockDialog.tsx': 1,
	'components/sidebar/Sidebar.tsx': 1,
	'components/sources/SourcePanel.tsx': 1,
	'editor/shared/incoming.ts': 1,
	'fill/FillLogins.tsx': 2,
	'routes/-home/commands.ts': 1,
	'routes/-home/connectNotice.ts': 3,
	'routes/-home/useListedNotes.ts': 1,
	'routes/-home/useNotebookActions.ts': 1,
	'routes/-home/useOpenPlace.ts': 7,
	'share/TakeShare.tsx': 1,
	'store/hooks.ts': 2,
};

const HOOKS = [
	'target.ts',
	'useDocumentTitle.ts',
	'useDomEvent.ts',
	'useDrawn.ts',
	'useEditorSync.ts',
	'useEscapeKey.ts',
	'useFlash.ts',
	'useFocusBack.ts',
	'useFocusOn.ts',
	'useHeld.ts',
	'useLastDrawn.ts',
	'useOnElement.ts',
	'usePressAway.ts',
	'usePressOutside.ts',
	'useStep.ts',
	'useTimer.ts',
];

const EFFECT_CALL = /\buse(?:Layout|Insertion)?Effect\(/gu;
const RENAMED = /\buse(?:Layout|Insertion)?Effect\s+as\b/u;
const WHOLE_REACT = /import\s+(?:\*\s+as\s+\w+|\w+)(?:\s*,\s*\{[^}]*\})?\s+from\s+'react'/u;

describe('effects outside the controlled hooks', () => {
	const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
		.filter((file) => /\.tsx?$/u.test(file))
		.map((file) => file.split('\\').join('/'))
		.map((file) => ({ file, code: readFileSync(join(SRC, file), 'utf8') }));
	const outside = sources.filter(({ file }) => !file.startsWith('hooks/'));

	it('finds the source it is meant to look at', () => {
		expect(sources.map(({ file }) => file)).toContain('store/hooks.ts');
		expect(sources.map(({ file }) => file)).toContain('hooks/useHeld.ts');
	});

	it('are no more than the record lists, file by file', () => {
		const over = outside.flatMap(({ file, code }) => {
			const calls = code.match(EFFECT_CALL)?.length ?? 0;
			return calls > (LEFT[file] ?? 0) ? [`${file}: ${String(calls)}`] : [];
		});
		expect(over).toEqual([]);
	});

	it('are not reached by another name where they are left', () => {
		const hidden = outside
			.filter(({ file }) => file in LEFT)
			.filter(({ code }) => RENAMED.test(code) || WHOLE_REACT.test(code))
			.map(({ file }) => file);
		expect(hidden).toEqual([]);
	});

	it('are never an effect event', () => {
		expect(
			sources.filter(({ code }) => code.includes('useEffectEvent')).map(({ file }) => file)
		).toEqual([]);
	});

	it('leave the step they are built on to the hooks', () => {
		expect(
			outside.filter(({ code }) => code.includes('useStep')).map(({ file }) => file)
		).toEqual([]);
	});

	it('live in the hooks the record names, and no other', () => {
		expect(readdirSync(join(SRC, 'hooks')).sort()).toEqual(HOOKS);
	});
});
