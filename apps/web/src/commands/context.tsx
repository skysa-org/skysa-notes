import {
	createContext,
	type ReactNode,
	useContext,
	useMemo,
	useState,
	useSyncExternalStore,
} from 'react';

import { useDomEvent } from '../hooks/useDomEvent.js';
import { useHeld, useSubscription } from '../hooks/useHeld.js';
import { type Chord, matchesChord } from './chord.js';
import {
	type Command,
	type CommandRegistry,
	createCommandRegistry,
	reachable,
} from './registry.js';

/**
 * The registry as React sees it: a provider around the app, a hook for
 * declaring a command, and a hook for reading the list.
 *
 * Deliberately not a store module with a singleton in it. A test renders the
 * app more than once in a file, and a registry outliving one render would carry
 * the previous test's commands into the next.
 */

const CommandsContext = createContext<CommandRegistry | undefined>(undefined);

export const CommandsProvider = ({ children }: { children: ReactNode }) => {
	// `useState`'s lazy initialiser rather than `useMemo`: both give one registry
	// for the life of the component, but `useMemo` is documented as a cache React
	// may throw away, and a registry thrown away would take every registration
	// with it.
	const [registry] = useState(createCommandRegistry);
	return <CommandsContext.Provider value={registry}>{children}</CommandsContext.Provider>;
};

const useRegistry = (): CommandRegistry => {
	const registry = useContext(CommandsContext);
	if (registry === undefined) {
		throw new Error('Commands are only available inside a CommandsProvider');
	}
	return registry;
};

/**
 * Declaring a command where nothing collects them is allowed, and does nothing.
 *
 * The two sides of the registry are not symmetric. A component that *offers* a
 * command should not require the collector to exist: it is describing what it
 * can do, and a screen rendered on its own — a test, a future route that has no
 * palette — is not wrong for having nobody listening. Reading the list is the
 * other way round: `useCommands` and `useShortcuts` exist only to serve a
 * registry, so asking for one that is not there is a mistake and says so. The
 * shell is where the provider goes, and that is where a missing one shows up.
 */
const useOptionalRegistry = (): CommandRegistry | undefined => useContext(CommandsContext);

/**
 * Declare a command for as long as this component is mounted.
 *
 * Registered again when what the palette shows of it changes — its label,
 * group, chord or whether it can run — and not for a new `run`, which a caller
 * that does not memoise it hands over every render: each registration tells
 * the palette, which would draw itself again for nothing (#455). The command
 * runs the latest `run` rendered, taken before paint on every commit, so it
 * does not close over stale state.
 */
export const useCommand = (command: Command): void => {
	const registry = useOptionalRegistry();
	const { id, label, group, chord, enabled, run } = command;
	const register = useMemo(
		() =>
			registry &&
			((listener: () => void) =>
				registry.register({ id, label, group, chord, enabled, run: listener })),
		[registry, id, label, group, chord, enabled]
	);
	useSubscription(register, run);
};

/**
 * Hold every chord for as long as this component is mounted.
 *
 * Mounted-for-the-duration rather than opened-and-closed by hand: the hold is
 * released by the same unmount that takes the dialog off the screen, so there
 * is no path on which the dialog goes away and the keyboard stays deaf.
 *
 * A no-op without a provider, for the same reason `useCommand` is: a dialog
 * rendered on its own is not wrong for having nobody to ask.
 *
 * Held before paint, not after: a passive hold is taken after the commit,
 * leaving a gap in which a keystroke could be handled unsuspended.
 * Near-unreachable — React flushes pending passive effects when a discrete
 * event reaches its root listener — but closing it costs nothing.
 */
export const useSuspendShortcuts = (): void => {
	const registry = useOptionalRegistry();
	const suspend = useMemo(() => registry && (() => registry.suspend()), [registry]);
	useHeld(suspend, { beforePaint: true });
};

export const useCommands = (): readonly Command[] => {
	const registry = useRegistry();
	return useSyncExternalStore(registry.subscribe, registry.list, registry.list);
};

/**
 * One listener for every chord in the app.
 *
 * One, rather than a listener per shortcut, because two listeners for the same
 * chord both fire and the second one's `preventDefault` comes too late to mean
 * anything. Here the first match wins and nothing after it runs.
 *
 * A disabled command still *takes* its chord. Otherwise pressing it would fall
 * through to the browser's own — `Mod+N` opening a window — which is a stranger
 * answer than nothing happening.
 *
 * A key is let through when somebody nearer the keystroke has already acted on
 * it. CodeMirror's default keymap is the case that matters: on a Mac its emacs
 * bindings take `Ctrl+K` to kill to end of line and `Ctrl+E` to end of line, and
 * a handled binding calls `preventDefault` but lets the event bubble. Without
 * this the raw editor deletes the rest of the line *and* opens the palette over
 * it, and the undo that would put it back is no longer reachable from where
 * focus has gone. A key held down is let through too: auto-repeat on `Mod+E`
 * would remount the editor several times a second, each remount flushing a
 * pending edit. And while a dialog is up nothing fires: it is the app asking for
 * an answer, and a chord that fires behind it acts on a screen the user cannot
 * see.
 *
 * The registry is read when a key is pressed, not subscribed to. The keyboard
 * needs the commands as they are at the moment of the keystroke, which is
 * exactly what asking then gives it, and subscribing would re-render the
 * component that calls this on every registration for nothing.
 */
export const useShortcuts = (): void => {
	const registry = useRegistry();
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.defaultPrevented || event.repeat || registry.suspended()) return;
		const hit = registry
			.list()
			.find(
				(command): command is Command & { chord: Chord } =>
					command.chord !== undefined &&
					matchesChord(command.chord, event) &&
					reachable(command.chord, event.target)
			);
		if (hit === undefined) return;
		event.preventDefault();
		if (hit.enabled) hit.run();
	};
	useDomEvent(window, 'keydown', onKeyDown);
};
