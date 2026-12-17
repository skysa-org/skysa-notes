import { useDomEvent } from '../../hooks/useDomEvent.js';

/**
 * A file dragged over the app where nothing takes it is refused, rather than
 * left to the browser — which opens a dropped file in place of the app, and a
 * note being written goes with it (#187). The editors take files, and
 * whatever else takes a drop says so first (`preventDefault`) — the clipboard,
 * while it is shown, everywhere else in the window (`ClipboardPanel`) — so the
 * guard stands aside for both: for anything already taken, and for anything an
 * editor can be typed into, which CodeMirror accepts without saying so (an
 * editable element takes a drop by default).
 *
 * Editable as the browser reckons it: by the nearest `contenteditable`, so the
 * bars a rich editor puts inside its text (`contenteditable="false"`, which
 * ProseMirror leaves every event in to) are refused like anywhere else. And
 * from the element a text node is in, which Firefox can aim a drag at.
 */

const carriesFiles = (event: DragEvent): boolean =>
	event.dataTransfer?.types.includes('Files') === true;

/** Whether a drag is over text that can be typed into, which takes a dropped file itself. */
export const inEditor = (target: EventTarget | null): boolean => {
	const element =
		target instanceof Node && !(target instanceof Element) ? target.parentElement : target;
	// Anything but `false` is editable: `true`, the empty string, `plaintext-only`.
	const value =
		element instanceof Element
			? element.closest('[contenteditable]')?.getAttribute('contenteditable')
			: undefined;
	return value !== undefined && value !== null && value.toLowerCase() !== 'false';
};

const refuse = (event: DragEvent): void => {
	if (event.defaultPrevented || !carriesFiles(event) || inEditor(event.target)) return;
	event.preventDefault();
	// eslint-disable-next-line functional/immutable-data -- the browser reads dropEffect back off the event, and there is nothing to return
	if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'none';
};

export const useFileDropGuard = (): void => {
	useDomEvent(window, 'dragover', refuse);
	useDomEvent(window, 'drop', refuse);
};
