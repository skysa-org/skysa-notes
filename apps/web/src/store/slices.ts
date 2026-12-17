import { cell } from '@skysa/storage';

import { nextTask } from '../lib/timers.js';

/**
 * Work over a whole library, done on the main thread a slice at a time (#275):
 * search's index, and every file of an import or a pull read before the
 * transaction that writes them. Done in one piece, it was a second, or ten,
 * on a phone, in which nothing the user did was answered.
 */

/**
 * How long a slice holds the thread, in milliseconds. A key pressed meanwhile
 * waits for at most one slice, where it waited for the whole of the work when
 * that was one piece.
 */
export const SLICE_MS = 8;

/**
 * The most items a slice takes, however fast they go: each slice copies the
 * items it may take, and copying all of those left, slice after slice, is
 * work that grows with the square of them.
 */
const SLICE_ITEMS = 256;

/**
 * `work` done to every item from `from` on, in order, the thread handed back
 * after each `SLICE_MS`, or `SLICE_ITEMS`. The first slice is done before this
 * returns, so a handful of items is done at once.
 */
export const eachInSlices = async <T>(
	items: readonly T[],
	work: (item: T) => void,
	from = 0
): Promise<void> => {
	const until = performance.now() + SLICE_MS;
	const next = cell(from);
	items.slice(from, from + SLICE_ITEMS).some((item) => {
		work(item);
		next.current += 1;
		return performance.now() >= until;
	});
	if (next.current >= items.length) return;
	await nextTask();
	await eachInSlices(items, work, next.current);
};
