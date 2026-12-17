# 0019. Effects and timers live in controlled modules

*2026-12-16. Adopted in the code; the lint rules that enforce it are on since 2026-12-17, with `@skysa/eslint-config` 1.2.0, counting each use since 1.2.1 (see "Adoption"). Cited in the code as §7, "Effects and timers". A `§` here means a section of [`ARCHITECTURE.md`](../ARCHITECTURE.md).*

**A component does not call `useEffect`, `useLayoutEffect`, `useInsertionEffect` or `useEffectEvent`, and no code in `src/` reaches for a timer, or a deferral, of its own.**
Effects live in a handful of named hooks in `apps/web/src/hooks/`, timers and deferrals in `apps/web/src/lib/timers.ts`, and a request a screen waits on in `apps/web/src/lib/request.ts`.
Everything else uses those, apart from the effects listed under "What is left", which a test holds to that list.

**Why.**
An effect is the place a bug hides in this app: a write after the draw that marks a note dirty when nothing was typed, a listener re-attached on every render that moves to the end of the queue, a request whose late answer lands on the next source.
A raw timer is usually a race patched with a delay, and it holds until a slower phone.
Each was reviewed one at a time; a named hook is reviewed once, tested once, and says at the call site what it is for.
The kit (record 0018) has lint rules that hold every app to this; the app moved first, and the rules, on since 2026-12-17, confirm it.

**The controlled modules.**

| Module | What it is for |
|---|---|
| `hooks/useHeld.ts` | `useHeld` (take something, hand back its release; a hold must return one, so it cannot stand in for a general effect), `useSubscription` (one listener on an emitter, always the latest), `useOnLeave` (run something when a key changes or the component goes) |
| `hooks/useDomEvent.ts` | A listener on a window, document or element, attached once, calling the latest handler |
| `hooks/useOnElement.ts` | Work on an element once it is drawn, again when its keys change, undone when it goes; `beforePaint` for layout |
| `hooks/useFocusOn.ts`, `useFocusBack.ts` | Where the focus goes when something opens or closes |
| `hooks/useLastDrawn.ts` | `useLastDrawn`, the last value drawn for a handler to read, written in a passive effect, so a passive cleanup reads the value before; it must not be replaced by `@skysa/client`'s `useLatest` (see "Notes keeps its own latest ref"). `useLatestBeforePaint` where a layout read needs it |
| `hooks/useTimer.ts` | `useTimeout` and `useTimer`: a timer owned by a component and cancelled when it goes |
| `hooks/target.ts` | `Held` and `resolveHeld`: an element given as itself or as a ref, for `useOnElement` and `useDomEvent` |
| `hooks/useDrawn.ts`, `useStep.ts`, `useEditorSync.ts`, `useDocumentTitle.ts`, `useEscapeKey.ts`, `useFlash.ts`, `usePressAway.ts`, `usePressOutside.ts` | One narrow job each, as named |
| `lib/timers.ts` | `setTimer(run, ms) => cancel`, `every`, `sleep`, `afterThis` (a microtask), `nextTask` (a task of its own, through a `MessageChannel`), `nextFrame`, `whenIdle`: the only module that names a browser timer or a deferral |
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
- Work handed back to the thread between slices is `nextTask` from `lib/timers.ts`.
- `Promise.resolve().then(…)`, `await null` and a `MessageChannel` round trip are not ways round the rule; they are the same timer unnamed.
  `store/slices.ts`'s `handBack` predated this; it moved to `lib/timers.ts` as `nextTask`, unchanged.
  Where a promise is only awaited, not deferred to, an `async` function says so (`failedAt` in `errors/reached.ts`, `landed` in `editor/shared/autosaveQueue.ts`, `createRequest`'s ask).

**What is left.**
Twenty-nine effects in seventeen files could not move without a redesign at the event level, and are baselined rather than hidden in a hook: `store/hooks.ts` 2, `routes/-home/useOpenPlace.ts` 7, `routes/-home/connectNotice.ts` 3, `routes/-home/commands.ts` 1, `routes/-home/useListedNotes.ts` 1, `routes/-home/useNotebookActions.ts` 1, `components/sidebar/Sidebar.tsx` 1, `components/sources/SourcePanel.tsx` 1, `components/scratchpad/useScratchpad.ts` 2, `components/scratchpad/Scratchpad.tsx` 1, `components/account/AccountPanel.tsx` 1, `components/account/useAsked.ts` 1, `components/secrets/UnlockDialog.tsx` 1, `components/passwords/PasswordItem.tsx` 2, `fill/FillLogins.tsx` 2, `share/TakeShare.tsx` 1, `editor/shared/incoming.ts` 1.
`SourcePanel` and `useNotebookActions` settle a rename both now, on a prop change, and on each change to the renaming store; no named hook says that honestly, so they stay plain effects rather than a `useHeld` with no release.
`skysa/no-effects` reports once per imported effect name, not per call, so lint reports eighteen for these: one per file, two for `fill/FillLogins.tsx`, which imports `useEffect` and `useLayoutEffect`.
No timer or deferral is left outside `lib/timers.ts`.
The baseline only shrinks.

**Notes keeps its own latest ref.**
`useLastDrawn` (and `useLatestBeforePaint`) stay in `hooks/useLastDrawn.ts`.
The kit's `useLatest` from `@skysa/client` is written at insertion time, so a cleanup of the commit that replaces a value reads the value being entered, as its own JSDoc says: the component's own cleanups, and every passive cleanup, read the new value; `useLastDrawn` is written in a passive effect, after every cleanup of that commit, so they read the value being left.
Five readers depend on that: `keyRef` and `saveRef` in `editor/shared/useAutosave.ts` (the flush on leave), `notify` in `editor/shared/editorBinding.ts` (the layout cleanup that keeps a note's secrets can emit an edit), `shownRef` in `components/note/useNoteSession.ts` (that edit's handler), and `latest` in `components/note/useFileCleanup.ts` (the visit's release reads the note being left).
With the kit's hook, autosave's flush on leave would write the outgoing note's text under the incoming note's key: data lost.
`tests/useLastDrawn.test.tsx` ("still holds the value before for a passive cleanup"), `tests/useAutosave.test.tsx` ("writes what a note held under that note, with that note's save, as another takes over"), `tests/useFileCleanup.test.tsx` ("reads the body a pull brought into the note being left, as another takes its place") and `tests/NoteView.test.tsx` ("is stored under the note it was typed in when another note takes over") pin it; each fails under an insertion-timed write.
The raw editor is keyed by its note in `components/note/NoteBody.tsx`, as the rich editor's provider is, so the outgoing editor is destroyed in the cleanup phase, ahead of the note's own flush.

**The kit's rules (`@skysa/eslint-config` 1.2.1, as released and read from its source).**
- Files: `**/src/**/*.{ts,tsx}` for `effects` and `timers`; only `*.test.ts(x)` and each rule's `allow` are exempt, so a `tests/` folder inside `src` is not.
- `skysa/no-effects`: `useEffect`, `useLayoutEffect`, `useInsertionEffect` and `useEffectEvent` by any binding: a named, aliased, namespace or default import, `React.x`, `React['x']`, a destructure, a `const` alias, a re-export, `await import('react')`.
  Since 1.2.1 it reports each use of an effect imported or destructured by name, following copies under another name; an effect reached inside a wrapper function, an object, an array, a class field or a call argument is still counted once (the kit's record 0004).
- `skysa/no-timers`: any reference, called or not, to `setTimeout`, `setInterval`, `setImmediate`, `requestAnimationFrame`, `requestIdleCallback` or `queueMicrotask`: as a global or a member of a global object, by a computed or run-time key (`globalThis['set' + 'Timeout']`, `window[k]`), through a cast, `?.`, a `const` alias, a destructure, `.call`/`.apply`/`.bind`, `Reflect.apply` or `Reflect.get` on a global object, and imports from `timers` or `node:timers`.
  It also refuses deferrals: `.then`, `.catch` or `.finally` directly on `Promise.resolve(…)`, `MessageChannel` in any value use, and `scheduler.postTask` and `scheduler.yield`.
  `afterThis(cb)` is the one sanctioned deferral.
- `skysa/no-comments`, in `comments.files` (by default `**/*.{ts,tsx,js,mjs,cjs}`), reporting once per refused line: a comment is allowed only as a shebang, a tool directive (`eslint-*`, `@ts-expect-error`, `@ts-ignore`, `@ts-check`, `@ts-nocheck`, `prettier-ignore`, `@vite-ignore`, `#__PURE__`, coverage ignores, `@vitest-environment`, `@jsx…`, `/// <reference>`), a comment that is nothing but vendor-doc URLs, JSDoc directly on an exported declaration or a member of an exported type, or a configured directive.
  A directive that switches a check off says why: an `eslint-disable`, `eslint-disable-line` or `eslint-disable-next-line` that names rules gives its reason after ` -- `, and a bare `@ts-expect-error` or `@ts-ignore` is refused; `eslint-enable` needs none.
  These are written, not baselined: each of the 46 that had no reason was given one when the rules went on.
  A disable naming a `skysa/` rule is reported, and so is a blanket disable, in every spelling ESLint reads (line or block, with or without a reason).
  The comments already in the code are baselined, not deleted; new and rewritten code carries its reasons in names, types, tests and these docs.
- Wired as `skysa({ …, hardening: { effects: { allow?, files?, hint? }, timers: { allow?, files?, hint? }, comments: { files?, ignores?, directives?, hint? } } })`.
- The kit's `@skysa/client` exports `setTimer(callback, ms) => cancel`, `sleep(ms) => Promise<void>`, `afterThis(callback)` (a microtask) and `useLatest(value) => getter`, imported as `import { setTimer, sleep, afterThis, useLatest } from '@skysa/client'`; they are not the platform's timers, so no allow-list entry is needed to import them.
- The kit exports `switchedOff(code, filename)`, which lists, as `line:column message`, each comment in `code` that switches a `skysa/` rule off or is a blanket disable, read with inline config ignored. It fails closed: a file it cannot parse, or one no configuration matches (one under `node_modules`, or of another language), is a finding of its own, so a caller walks code files only.
- The baseline is ESLint's bulk suppressions (`eslint-suppressions.json`), per file and rule; a file that gains one more violation reports all of its own, so fewer is better.
  The suppressions file counts per rule and file, not per message, so a comment traded for a directive that switches a `skysa/` rule off in a baselined file passes `pnpm lint`; the `switchedOff` check in the hardening test (step 8) is what refuses it, and must stay.
  Since 1.2.1 `no-effects` counts each use, so the suppressions file holds a file to its number of calls; the hardening test (step 8) still counts them itself as a second check, which also catches the forms the kit counts once.
  `pnpm lint` fails on a suppression that no longer occurs (ESLint exits 2 and names `--prune-suppressions`), so the baseline only shrinks.

## Adoption

Done on 2026-12-17, once `@skysa/eslint-config` 1.2.0 was released from a tag on the kit's `main` (record 0018), in one change, as below; where a step turned out different from the plan, it says so.

1. Pin it exactly in the root `package.json` (`"@skysa/eslint-config": "1.2.0"`) and run `pnpm install`.
   Every other `@skysa/*` package moved from 1.1.0 to 1.2.0 with it, since the kit's packages share one version (record 0018).
   The kit's `useInstanceConfig` is a `useSyncExternalStore` store in 1.2.0, subscribed by its client, so a client made anew on every render asks again on every render, in microtasks that starve the timers: the one test that did (`tests/SourceTabs.test.tsx`, the compact bar's dropdown) holds its client now; the app passes `api`, which never changes. From 1.2.1 an answer equal to the one held does not render again, so such a client no longer loops, though it still sends one `/api/config` request per render; a client stays made once, outside render.
2. In `eslint.config.js`, inside the `skysa({ … })` call, after `syntax: SYNTAX,` (no comments on the new lines):

   ```js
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
   ```

   No `comments.directives` are needed: the directive-like comments are `eslint-disable` lines for the react-hooks, functional, `no-control-regex`, `no-restricted-syntax` and typescript-eslint rules and `@ts-expect-error` lines with their reasons, all within the built-in allowances; the one `@ts-nocheck` is in a generated file already in `ignores`.
   The 46 `eslint-disable` lines that named a rule and gave no reason each carry one after ` -- ` now; where a comment above said why, it became the reason and went.
3. In `eslint.config.js`, one more entry in `blocks`, next to the `lib/` block, so the controlled hooks cannot grow app knowledge (it landed with the rest; as written it also carries `NO_USE_LATEST`, step 4):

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

4. With 1.2.0 pinned (step 1): `apps/web/src/lib/timers.ts` stops defining `setTimer`, `sleep` and `afterThis` and re-exports them from `@skysa/client` (the signatures match), which needs `CLIENT_BELOW_SYNC(['afterThis', 'setTimer', 'sleep'])` on the `lib/` block; it keeps `every`, `nextTask`, `nextFrame` and `whenIdle`, so it stays in `timers.allow`.
   The signatures were checked against `lib/timers.ts` before the switch, and match.
   The fill window takes them through `lib/timers.ts`, so `tests/fillImports.test.ts` lists them and the kit's `timers.js`, which imports nothing.
   And `apps/web` refuses the kit's `useLatest`: a `no-restricted-imports` entry for `useLatest` from `@skysa/client`, naming `useLastDrawn` ("Notes keeps its own latest ref"), as `NO_USE_LATEST` in `eslint.config.js`.
   Flat config replaces a rule's options rather than merging them, so it is in a block for all of `apps/web` and again in every `apps/web` block that sets `no-restricted-imports` (the store, sync, lib, hooks and editor blocks).
5. Baseline, once:

   ```
   pnpm exec eslint . --suppress-rule skysa/no-comments --suppress-rule skysa/no-effects
   ```

   Never suppress `skysa/no-timers`: it must report nothing, and anything it finds is fixed.
   Commit the generated `eslint-suppressions.json` at the root, and check its `skysa/no-effects` entries against the list under "What is left".
   As generated on 2026-12-17: 19,275 `skysa/no-comments` and 18 `skysa/no-effects` (one per imported name in the seventeen files listed, two for `fill/FillLogins.tsx`), 19,293 in all; `skysa/no-timers` found nothing.
   With 1.2.1, the same day, `skysa/no-effects` counts each use: every newly reported place was checked against the list under "What is left" (29 calls in the same seventeen files, none new) before `pnpm exec eslint . --suppress-rule skysa/no-effects` raised the counts, for 19,304 in all.
   The six comment lines in `hooks/useFocusBack.ts`, `hooks/usePressAway.ts` and `hooks/usePressOutside.ts` went first (into names and the export's JSDoc), so nothing under `hooks/` is in the baseline.
6. In the root `package.json` scripts, add `"lint:prune": "eslint . --prune-suppressions"`.
   `pnpm lint` (`eslint .`) already fails on a suppression that no longer occurs, which is what keeps the baseline shrink-only; `--pass-on-unpruned-suppressions` is never passed.
7. Add `eslint-suppressions.json` to `.prettierignore`.
8. Extend `apps/web/tests/hardening.test.ts`, which already counts the calls, with:
   - reading `eslint-suppressions.json` from the root and finding no `skysa/no-timers` entry;
   - finding no directive that switches a `skysa/` rule off, using the kit's `switchedOff(code, filename)`;
   - finding no entry for a path under `apps/web/src/hooks/` or for `apps/web/src/lib/timers.ts`, since the allow list, not the baseline, is what excuses them;
   - finding both allow globs, exactly, in the text of `eslint.config.js`;
   - a `CEILING` that equals the total of every count in `eslint-suppressions.json`, tested for equality: after `pnpm lint:prune`, `CEILING` is lowered in the same change.
   The walk for `switchedOff` is every code file of the repository (`.js`, `.jsx`, `.ts`, `.tsx` and their `m`/`c` forms), less what the lint does not read (`node_modules`, `dist`, `dev-dist`, `coverage`, `.wrangler`, `.claude`, `.git`, and the generated `routeTree.gen.ts` and `worker-configuration.d.ts`), since it fails closed on anything else.
   `@skysa/eslint-config` ships no types, so `apps/web/tests/eslint-config.d.ts` declares `switchedOff`.
9. A changeset (`pnpm run changeset --empty` where nothing observable moved), and this record's status line updated to say the rules are on.
   The kit's other packages moved too (step 1), so the changeset is a patch.
