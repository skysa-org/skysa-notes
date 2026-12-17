import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { switchedOff } from '@skysa/eslint-config';
import { describe, expect, it } from 'vitest';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const ROOT = join(SRC, '..', '..', '..');

const CEILING = 19293;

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

	it('are not reached by another name', () => {
		const hidden = outside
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

const NOT_LINTED = new Set([
	'.git',
	'.claude',
	'.wrangler',
	'coverage',
	'dev-dist',
	'dist',
	'node_modules',
	'routeTree.gen.ts',
	'worker-configuration.d.ts',
]);
const CODE = /\.[cm]?[jt]sx?$/u;

const codeUnder = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		if (NOT_LINTED.has(entry.name)) return [];
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return codeUnder(path);
		return entry.isFile() && CODE.test(entry.name) ? [path] : [];
	});

type Suppressions = Readonly<Record<string, Readonly<Record<string, Readonly<{ count: number }>>>>>;

describe('the lint baseline', () => {
	const suppressions = JSON.parse(
		readFileSync(join(ROOT, 'eslint-suppressions.json'), 'utf8')
	) as Suppressions;
	const entries = Object.entries(suppressions).flatMap(([file, rules]) =>
		Object.entries(rules).map(([rule, { count }]) => ({ file, rule, count }))
	);

	it('holds no timer: skysa/no-timers is fixed, never baselined', () => {
		expect(entries.filter(({ rule }) => rule === 'skysa/no-timers')).toEqual([]);
	});

	it('baselines only skysa/no-comments and skysa/no-effects', () => {
		expect([...new Set(entries.map(({ rule }) => rule))].sort()).toEqual([
			'skysa/no-comments',
			'skysa/no-effects',
		]);
	});

	it('excuses the controlled modules by the allow list, not by the baseline', () => {
		expect(
			entries
				.map(({ file }) => file)
				.filter(
					(file) =>
						file.startsWith('apps/web/src/hooks/') ||
						file === 'apps/web/src/lib/timers.ts'
				)
		).toEqual([]);
	});

	it('baselines an effect only in the files the record lists, once per imported name', () => {
		const effects = Object.fromEntries(
			entries
				.filter(({ rule }) => rule === 'skysa/no-effects')
				.map(({ file, count }) => [file.replace('apps/web/src/', ''), count])
		);
		expect(effects).toEqual({
			...Object.fromEntries(Object.keys(LEFT).map((file) => [file, 1])),
			'fill/FillLogins.tsx': 2,
		});
	});

	it('equals CEILING: after pnpm lint:prune, CEILING is lowered in the same change', () => {
		expect(entries.reduce((total, { count }) => total + count, 0)).toBe(CEILING);
	});

	it('names both allow globs, exactly, in eslint.config.js', () => {
		const config = readFileSync(join(ROOT, 'eslint.config.js'), 'utf8');
		expect(config).toContain("allow: ['apps/web/src/hooks/**'],");
		expect(config).toContain("allow: ['apps/web/src/lib/timers.ts'],");
	});
});

describe('switching a skysa rule off', () => {
	it('is done by no comment in any code file of the repository', () => {
		const files = codeUnder(ROOT);
		expect(files.map((file) => relative(ROOT, file))).toContain('eslint.config.js');
		const found = files.flatMap((file) =>
			switchedOff(readFileSync(file, 'utf8'), file).map(
				(finding) => `${relative(ROOT, file)}:${finding}`
			)
		);
		expect(found).toEqual([]);
	}, 120_000);
});
