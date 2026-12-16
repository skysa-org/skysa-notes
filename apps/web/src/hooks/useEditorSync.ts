import { useStep } from './useStep.js';

/** Keeps an editor React does not draw in step: runs `sync` after a draw while ready (every draw without keys, else when ready or a key changed), cleaned up before the next run and on unmount. */
export const useEditorSync = (
	ready: boolean,
	sync: () => void | (() => void),
	keys?: readonly unknown[]
): void => {
	useStep(() => (ready ? true : undefined), sync, keys, false);
};
