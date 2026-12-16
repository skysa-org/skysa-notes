# 0019. Effects and timers live in controlled modules

*2026-12-16. Adopted in the code; the lint rules that enforce it wait for `@skysa/eslint-config` 1.2.0, which is not released yet (see "Adoption"). Cited in the code as §7, "Effects and timers". A `§` here means a section of [`ARCHITECTURE.md`](../ARCHITECTURE.md).*

**A component does not call `useEffect`, `useLayoutEffect` or `useInsertionEffect`, and no code in `src/` reaches for a timer of its own.**
Effects live in a handful of named hooks in `apps/web/src/hooks/`, timers in `apps/web/src/lib/timers.ts`, and a request a screen waits on in `apps/web/src/lib/request.ts`.
Everything else uses those.

**Why.**
An effect is the place a bug hides in this app: a write after the draw that marks a note dirty when nothing was typed, a listener re-attached on every render that moves to the end of the queue, a request whose late answer lands on the next source.
A raw timer is usually a race patched with a delay, and it holds until a slower phone.
Each was reviewed one at a time; a named hook is reviewed once, tested once, and says at the call site what it is for.
The kit (record 0018) is adding lint rules that hold every app to this, so the app moved first and the rules will only confirm it.

**The controlled modules.**

| Module | What it is for |
|---|---|
| `hooks/useHeld.ts` | `useHeld` (take something, hand back its release), `useSubscription` (one listener on an emitter, always the latest), `useOnLeave` (run something when a key changes or the component goes) |
| `hooks/useDomEvent.ts` | A listener on a window, document or element, attached once, calling the latest handler |
| `hooks/useOnElement.ts` | Work on an element once it is drawn, again when its keys change, undone when it goes; `beforePaint` for layout |
| `hooks/useFocusOn.ts`, `useFocusBack.ts` | Where the focus goes when something opens or closes |
| `hooks/useLatest.ts` | The latest value for a handler to read (`useLatestBeforePaint` where a layout read needs it) |
| `hooks/useTimer.ts` | `useTimeout` and `useTimer`: a timer owned by a component and cancelled when it goes |
| `hooks/useDrawn.ts`, `useStep.ts`, `useEditorSync.ts`, `useDocumentTitle.ts`, `useEscapeKey.ts`, `useFlash.ts`, `usePressAway.ts`, `usePressOutside.ts` | One narrow job each, as named |
| `lib/timers.ts` | `setTimer(run, ms) => cancel`, `every`, `sleep`, `afterThis` (a microtask), `nextFrame`, `whenIdle`: the only module that names a browser timer |
| `lib/request.ts` | `createRequest`, a per-instance store whose first subscriber starts the request and whose last one aborts it, read through `useSyncExternalStore` |

`hooks/` sits on `lib/` alone and knows nothing of the app, so a hook cannot grow into a second copy of a screen.
A new hook in `hooks/` is a reviewed change, not a place to put an effect that did not fit elsewhere.

**What replaces an effect.**
- A value worked out from props or state is worked out during render.
- Something outside React that changes is a store read with `useSyncExternalStore`; a request is a `createRequest` store.
- What a user does is answered in the event handler, not by watching state for its result.
- State that starts over for a new item is a `key` on the component.
- Otherwise, one of the named hooks above, or a new narrow one in `hooks/`.

**What replaces a timer.**
- A timer that papers over a race goes: wait for the promise, the event or the store change, and put things in the right order.
- UI state that depends on time passing is worked out in render from a clock that is passed in.
- A deadline on a request is `AbortSignal.timeout`.
- Where time is the feature (a debounce, an expiry, an animation frame, idle work), `setTimer` and its siblings from `lib/timers.ts`, or `useTimeout`/`useTimer` in a component.
- `Promise.resolve().then(…)`, `await null` and a `MessageChannel` round trip are not ways round the rule; they are the same timer unnamed.
  `store/slices.ts`'s `handBack` predates this and is a candidate to move into `lib/timers.ts`.

**What is left.**
Twenty-eight effects in fifteen files could not move without a redesign at the event level, and are to be baselined rather than hidden in a hook: `store/hooks.ts` 2, `routes/-home/useOpenPlace.ts` 7, `routes/-home/connectNotice.ts` 3, `routes/-home/commands.ts` 1, `routes/-home/useListedNotes.ts` 1, `components/sidebar/Sidebar.tsx` 1, `components/scratchpad/useScratchpad.ts` 2, `components/scratchpad/Scratchpad.tsx` 1, `components/account/AccountPanel.tsx` 1, `components/account/useAsked.ts` 1, `components/secrets/UnlockDialog.tsx` 1, `components/passwords/PasswordItem.tsx` 2, `fill/FillLogins.tsx` 2, `share/TakeShare.tsx` 1, `editor/shared/incoming.ts` 1.
No timer is left outside `lib/timers.ts`.
The baseline only shrinks.

**The kit's rules (`@skysa/eslint-config` 1.2.0, provisional).**
- `skysa/no-effects`, in `**/src/**/*.{ts,tsx}` but tests and an allow list: the three effect hooks by any binding (named or aliased import, `React.useEffect`, `React['useEffect']`, a destructure, a re-export).
  `useEffectEvent` and a local binding that happens to be named `useEffect` are not flagged.
- `skysa/no-timers`, in the same files: any reference, called or not, to `setTimeout`, `setInterval`, `setImmediate`, `requestAnimationFrame`, `requestIdleCallback` or `queueMicrotask`, as a global or through `globalThis`, `window`, `self` or `global`, and imports from `timers` or `timers/promises`.
  `clearTimeout`, `AbortSignal.timeout` and `typeof` in a type are not flagged.
- `skysa/no-comments`, in every code file: a comment is allowed only as a shebang, a tool directive (`eslint-*`, `@ts-expect-error`, `prettier-ignore`, `@vite-ignore`, `#__PURE__`, coverage ignores, `@vitest-environment`, `/// <reference>`), a comment that is nothing but vendor-doc URLs, JSDoc directly on an exported declaration or a member of an exported type, or a configured directive.
  A disable naming a `skysa/` rule, or a blanket disable, is reported.
  The comments already in the code are baselined, not deleted; new and rewritten code carries its reasons in names, types, tests and these docs.
- Wired as `skysa({ …, hardening: { effects: { allow }, timers: { allow }, comments: { files?, ignores?, directives? } } })`; the option names are to be checked against the release.
- The baseline is ESLint's bulk suppressions (`eslint-suppressions.json`), per file and rule; a file that gains one more violation reports all of its own, so fewer is better.

## Adoption

Not before `@skysa/eslint-config` 1.2.0 is a released version, published from a tag on the kit's `main` (record 0018).
Then, in one pull request:

1. Pin it exactly in the root `package.json` (`"@skysa/eslint-config": "1.2.0"`) and run `pnpm install`.
2. In `eslint.config.js`, inside the `skysa({ … })` call, after `syntax: SYNTAX,` (no comments on the new lines):

   ```js
   	hardening: {
   		effects: { allow: ['apps/web/src/hooks/**/*.{ts,tsx}'] },
   		timers: { allow: ['apps/web/src/lib/timers.ts'] },
   		comments: {},
   	},
   ```

   No `comments.directives` are needed: the directive-like comments in `src` are `eslint-disable` lines for the react-hooks and functional rules and one `@ts-nocheck`, all within the built-in allowances, and generated files are already in `ignores`.
3. In `eslint.config.js`, one more entry in `blocks`, next to the `lib/` block, so the controlled hooks cannot grow app knowledge (this uses only what 1.1.0 exports, so it may land earlier):

   ```js
   		{
   			files: ['apps/web/src/hooks/**/*.{ts,tsx}'],
   			rules: {
   				'no-restricted-imports': [
   					'error',
   					{
   						paths: [CLIENT_BELOW_SYNC()],
   						patterns: [
   							NOT_ABOVE(
   								['components', 'editor', 'store', 'routes', 'sync', 'secrets', 'fill', 'share', 'install', 'pictures', 'commands'],
   								'hooks/ sits on lib/ alone: it imports nothing else of the app.'
   							),
   						],
   					},
   				],
   			},
   		},
   ```

4. Baseline, once:

   ```
   pnpm exec eslint . --suppress-rule skysa/no-comments --suppress-rule skysa/no-effects
   ```

   Never suppress `skysa/no-timers`: it must report nothing, and anything it finds is fixed.
   Commit the generated `eslint-suppressions.json` at the root, and check its `skysa/no-effects` entries against the list under "What is left".
5. In the root `package.json` scripts, add `"lint:prune": "eslint . --prune-suppressions"`.
   `pnpm lint` (`eslint .`) already fails on a suppression that no longer occurs, which is what keeps the baseline shrink-only; `--pass-on-unpruned-suppressions` is never passed.
6. Add `eslint-suppressions.json` to `.prettierignore`.
7. Add `apps/web/tests/hardening.test.ts`, beside `docComments.test.ts`, which:
   - reads `eslint-suppressions.json` from the root;
   - finds no `skysa/no-timers` entry;
   - finds the files with a `skysa/no-effects` entry equal to the fifteen above, each at most at its recorded count (lower passes; higher, or a new file, fails);
   - finds no entry for a path under `apps/web/src/hooks/` or for `apps/web/src/lib/timers.ts`, since the allow list, not the baseline, is what excuses them;
   - finds exactly the expected file names in `apps/web/src/hooks/`, so a new controlled hook is a reviewed change;
   - scans `apps/*/src` and `packages/*/src` for `Promise.resolve().then(`, `await null` and `await undefined`, and finds none;
   - finds both allow globs, exactly, in the text of `eslint.config.js`.
8. A changeset (`pnpm run changeset --empty` where nothing observable moved), and this record's status line updated to say the rules are on.
