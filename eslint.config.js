import {
	BROWSER_ONLY_GLOBALS,
	CELL_SYNTAX,
	NODE_BUILTINS,
	NOT_ABOVE,
	RESTRICTED_SYNTAX,
	skysa,
} from '@skysa/eslint-config';
import globals from 'globals';

/**
 * The lint every Skysa repository shares is the kit's (`@skysa/eslint-config`,
 * docs/decisions/0018-the-shared-kit.md); what follows is this app's own: its
 * marker for the rich editor's changes, its words, its layers, and what core
 * and the Worker's entry may reach.
 */

/**
 * Syntax this app refuses, on top of the kit's (`RESTRICTED_SYNTAX`, which
 * `skysa()` sets with this wherever it sets the rule). A block below that sets
 * `no-restricted-syntax` itself spreads all three lists: flat config replaces a
 * rule's options rather than merging them.
 */
const SYNTAX = [
	{
		// The rich editor's marker for a change the app made (#456): set with
		// `appChange` and asked with `isAppChange`, so that what counts as the
		// app's is decided in `apps/web/src/editor/shared/dirty.ts` and nowhere else.
		selector:
			"Literal[value='skysa/programmatic'], TemplateElement[value.cooked='skysa/programmatic']",
		message:
			"mark the app's own change with appChange(tr) and ask with isAppChange(tr), from editor/shared/dirty.ts (#456).",
	},
];

/** The web app's store: the data layer, below the sync layer and the UI. */
const STORE_LAYER = NOT_ABOVE(
	[
		'components',
		'editor',
		'routes',
		'sync',
		'secrets',
		'fill',
		'share',
		'install',
		'pictures',
		'commands',
	],
	'the store is the data layer: it does not import the sync layer, the UI or the editors.'
);

/** The web app's sync layer: it drives the store, below the UI. */
const SYNC_LAYER = NOT_ABOVE(
	[
		'components',
		'routes',
		'editor',
		'secrets',
		'fill',
		'share',
		'install',
		'pictures',
		'commands',
	],
	'the sync layer drives the store; it does not import the UI.'
);

/**
 * What a layer below the sync layer may take from the kit's client, which
 * holds the sync layer now (the scheduler, the API client, the relay): its
 * emitter and store, and in the store, the credentials' table too.
 */
const CLIENT_BELOW_SYNC = (also = []) => ({
	name: '@skysa/client',
	allowImportNames: ['createEmitter', 'createStore', ...also],
	message:
		'the kit’s client holds the sync layer: below it, take only its emitter and store (and in the store, the credentials’ table).',
});

const NO_USE_LATEST = {
	name: '@skysa/client',
	importNames: ['useLatest'],
	message:
		'use useLastDrawn from apps/web/src/hooks/useLastDrawn.ts: a cleanup reads the value being left, which autosave’s flush on leave needs (docs/decisions/0019, "Notes keeps its own latest ref").',
};

/**
 * Words the user reads, written straight into JSX: a sentence there is one no
 * translation can reach. They come from the catalog, `t()` in
 * `apps/web/src/i18n/t.ts` (docs/ARCHITECTURE.md §7, "The app's words").
 *
 * JSX text, and the text of the props that are read out or shown — a label, a
 * title, a placeholder, `aria-label`, and a component's own `…Label`, `…Text`
 * and `…Message` — whether written as a string, a template or either arm of a
 * condition. Only JSX can be told apart this way: in a `.ts` file a string may
 * be a message or a key, and that is left to review.
 */
const LETTERS = '/[A-Za-z]/';
const SHOWN_PROP =
	'JSXAttribute[name.name=/^(aria-(label|description|roledescription|valuetext|placeholder)|title|placeholder|alt|label|text|message|description|[a-z]+(Label|Text|Title|Message))$/]';
const INLINE_WORDS = [
	`JSXText[value=${LETTERS}]`,
	`${SHOWN_PROP} > Literal[value=${LETTERS}]`,
	...[':matches(JSXElement, JSXFragment)', SHOWN_PROP].flatMap((parent) => {
		const said = `${parent} > JSXExpressionContainer`;
		return [
			`${said} > Literal[value=${LETTERS}]`,
			`${said} > :matches(ConditionalExpression, LogicalExpression) > Literal[value=${LETTERS}]`,
			`${said} > ConditionalExpression > ConditionalExpression > Literal[value=${LETTERS}]`,
			`${said} > TemplateLiteral > TemplateElement[value.raw=${LETTERS}]`,
		];
	}),
].map((selector) => ({
	selector,
	message: "Words the user reads come from the catalog: t('…') from src/i18n/t.js.",
}));

/** What nothing in packages/core/src may import. */
const CORE_IMPORTS = [
	{
		group: NODE_BUILTINS,
		message: 'packages/core must not depend on Node built-ins.',
	},
	{
		group: ['@skysa/web', '@skysa/api', '**/apps/**'],
		message: 'packages/core must not import from apps/*.',
	},
	{
		// The kit's engine and what is above it are handed this app's folder and
		// format (record 0018); core, which is this app's, sits beside storage.
		group: ['sync', 'client', 'server', 'pwa'].flatMap((kit) => [
			`@skysa/${kit}`,
			`@skysa/${kit}/*`,
		]),
		message: 'packages/core uses of the kit only @skysa/protocol and @skysa/storage.',
	},
];

/** The Worker runs without `nodejs_compat`, so none of Node's modules are there. */
const NO_NODE_IN_THE_WORKER = {
	group: NODE_BUILTINS,
	message: 'the Worker runs without nodejs_compat — Web Crypto and fetch only.',
};

export default skysa({
	root: import.meta.dirname,
	ignores: [
		// vite-plugin-pwa's generated dev service worker.
		'**/dev-dist/**',
		// Generated by TanStack Router from src/routes, committed only so a fresh
		// clone can typecheck without first running Vite.
		'**/routeTree.gen.ts',
		// Generated by `wrangler types` from wrangler.toml.
		'**/worker-configuration.d.ts',
	],
	// Handed in rather than detected; keep in sync with apps/web's react dependency.
	react: { files: ['apps/web/**/*.{ts,tsx}'], version: '19.3.0' },
	syntax: SYNTAX,
	hardening: {
		effects: {
			allow: ['apps/web/src/hooks/**'],
			hint: 'Use a hook from apps/web/src/hooks/ (useHeld, useSubscription, useOnLeave, useDomEvent, useOnElement, useFocusOn, useFocusBack, useEditorSync, useTimeout, useTimer, useLastDrawn), or a createRequest store from apps/web/src/lib/request.ts for something a screen waits on.',
		},
		timers: {
			allow: ['apps/web/src/lib/timers.ts'],
			hint: 'Use setTimer, every, sleep, afterThis, nextTask, nextFrame or whenIdle from apps/web/src/lib/timers.ts, or useTimer in a component.',
		},
		comments: {
			hint: 'Say why in docs/ARCHITECTURE.md or a record in docs/decisions/; only /** JSDoc */ on an export stays in code.',
		},
	},
	blocks: [
		// ---- The app's words ------------------------------------------------

		{
			// The cell rule too, since this sets the rule again for every .tsx.
			files: ['apps/web/src/**/*.tsx'],
			rules: {
				'no-restricted-syntax': [
					'error',
					...RESTRICTED_SYNTAX,
					...SYNTAX,
					...INLINE_WORDS,
					...CELL_SYNTAX,
				],
			},
		},

		// ---- Boundaries -----------------------------------------------------

		{
			// packages/core must stay framework-free and portable: browser, Node,
			// Workers. Its tsconfig includes lib.dom for the web standards it does
			// use; these are the globals that would tie it to a browser.
			files: ['packages/core/src/**/*.ts'],
			languageOptions: { globals: globals.browser },
			rules: {
				'no-restricted-globals': [
					'error',
					...BROWSER_ONLY_GLOBALS.map((name) => ({
						name,
						message: 'packages/core must run in the browser, Node and Workers alike.',
					})),
				],
				'no-restricted-imports': ['error', { patterns: CORE_IMPORTS }],
			},
		},
		{
			// names/ sits below markdown, which names files by it; reaching up
			// into it would bring the cycle back. The names the sync engine and
			// the adapters use are the kit's (`@skysa/storage`).
			files: ['packages/core/src/names/**/*.ts'],
			rules: {
				'no-restricted-imports': [
					'error',
					{
						patterns: [
							...CORE_IMPORTS,
							NOT_ABOVE(['markdown'], 'names/ sits below markdown.'),
						],
					},
				],
			},
		},
		{
			// No Node built-ins in the Worker's entry, nor in what this package
			// offers a deployment's own: the entry module is the likeliest place
			// for one to appear, and `wrangler deploy --dry-run` bundles one
			// without a word, so only the deployed Worker would find out. `pnpm
			// typecheck` refuses it too, through `tsconfig.src.json` (src with no
			// Node types; `tsconfig.json` holds the tests, which pull @types/node
			// in), but this says why, and says it first. The server itself is the
			// kit's (`@skysa/server`), which holds its own code to the same.
			files: ['apps/api/src/**/*.ts'],
			languageOptions: { globals: globals.node },
			rules: {
				'no-restricted-imports': ['error', { patterns: [NO_NODE_IN_THE_WORKER] }],
			},
		},
		{
			// Only worker.ts may read *configuration* (CLAUDE.md): the server is
			// handed it through createApp(options). There are three ways in. This
			// block refuses two: the bare `process` and `globalThis.process`. The
			// third, importing `node:process`, is a Node built-in, which the block
			// above already refuses everywhere in apps/api/src. Setting
			// `no-restricted-imports` here would replace that block's list for
			// these files rather than add to it, so this one sets none.
			files: ['apps/api/src/**/*.ts'],
			ignores: ['apps/api/src/worker.ts'],
			rules: {
				'no-restricted-globals': [
					'error',
					{
						name: 'process',
						message:
							'apps/api reads env only in src/worker.ts; take config via createApp(options).',
					},
				],
				'no-restricted-syntax': [
					'error',
					...RESTRICTED_SYNTAX,
					...SYNTAX,
					...CELL_SYNTAX,
					{
						selector:
							"MemberExpression[object.name='globalThis'][property.name='process']",
						message:
							'apps/api reads env only in src/worker.ts; take config via createApp(options).',
					},
				],
			},
		},
		{
			// Workers has no logger binding and no stdout: `console` is the only
			// sink Cloudflare's observability and `wrangler tail` read. Scoped to
			// the entry, which reports a configuration it cannot boot with.
			files: ['apps/api/src/worker.ts'],
			rules: { 'no-console': 'off' },
		},

		{
			files: ['apps/web/**/*.{ts,tsx}'],
			rules: { 'no-restricted-imports': ['error', { paths: [NO_USE_LATEST] }] },
		},
		{
			// The web app's lower layers. The store is the data layer: Dexie
			// tables and the hooks that read them. The sync layer drives the
			// engine against that store. Neither may import the UI or anything
			// built on top of them, so each can be read, tested and changed
			// without the screens.
			files: ['apps/web/src/store/**/*.{ts,tsx}'],
			rules: {
				'no-restricted-imports': [
					'error',
					{
						paths: [
							CLIENT_BELOW_SYNC(['CredentialRecord', 'PENDING_CREDENTIAL_ID']),
							NO_USE_LATEST,
						],
						patterns: [STORE_LAYER],
					},
				],
			},
		},
		{
			files: ['apps/web/src/sync/**/*.{ts,tsx}'],
			rules: {
				'no-restricted-imports': [
					'error',
					{ paths: [NO_USE_LATEST], patterns: [SYNC_LAYER] },
				],
			},
		},
		{
			// The bottom layer: plain browser helpers, for anything above to use.
			files: ['apps/web/src/lib/**/*.{ts,tsx}'],
			rules: {
				'no-restricted-imports': [
					'error',
					{
						paths: [
							CLIENT_BELOW_SYNC(['afterThis', 'setTimer', 'sleep']),
							NO_USE_LATEST,
						],
						patterns: [
							NOT_ABOVE(
								[
									'components',
									'editor',
									'store',
									'routes',
									'sync',
									'secrets',
									'fill',
									'share',
									'install',
									'pictures',
									'commands',
								],
								'lib/ is the bottom layer: it imports nothing of the app.'
							),
						],
					},
				],
			},
		},
		{
			files: ['apps/web/src/hooks/**/*.{ts,tsx}'],
			rules: {
				'no-restricted-imports': [
					'error',
					{
						paths: [CLIENT_BELOW_SYNC(), NO_USE_LATEST],
						patterns: [
							NOT_ABOVE(
								[
									'components',
									'editor',
									'store',
									'routes',
									'sync',
									'secrets',
									'fill',
									'share',
									'install',
									'pictures',
									'commands',
								],
								'hooks/ sits on lib/ alone: it imports nothing else of the app.'
							),
						],
					},
				],
			},
		},

		{
			// The editors are views over a note's markdown (CLAUDE.md): they may use
			// the store and shared UI pieces, but not the screens that hold them or
			// the sync layer behind those.
			files: ['apps/web/src/editor/**/*.{ts,tsx}'],
			rules: {
				'no-restricted-imports': [
					'error',
					{
						paths: [CLIENT_BELOW_SYNC(), NO_USE_LATEST],
						patterns: [
							NOT_ABOVE(
								['routes', 'sync'],
								'the editors are views: they do not import routes or the sync layer.'
							),
						],
					},
				],
			},
		},
		{
			// What both editors use, and the raw one, know nothing of the rich one.
			// Replaces the rule above for these files, so it says that again.
			files: ['apps/web/src/editor/{raw,shared}/**/*.{ts,tsx}'],
			rules: {
				'no-restricted-imports': [
					'error',
					{
						paths: [CLIENT_BELOW_SYNC(), NO_USE_LATEST],
						patterns: [
							NOT_ABOVE(
								['routes', 'sync'],
								'the editors are views: they do not import routes or the sync layer.'
							),
							NOT_ABOVE(
								['rich', 'toolbar'],
								'raw/ and shared/ do not depend on the rich editor (ProseMirror).'
							),
						],
					},
				],
			},
		},

		// ---- The bookmarklet ----------------------------------------------------

		{
			// Plain JavaScript a bookmark runs in another site's page
			// (`apps/web/src/fill/bookmarklet.ts`): of the page's globals, these and
			// nothing else, so it cannot come to need one a page may not have.
			files: ['apps/web/src/fill/bookmarkletCode.js'],
			languageOptions: {
				sourceType: 'script',
				globals: Object.fromEntries(
					[
						'addEventListener',
						'alert',
						'document',
						'Event',
						'getComputedStyle',
						'Node',
						'open',
						'removeEventListener',
					].map((name) => [name, 'readonly'])
				),
			},
		},
	],
});
