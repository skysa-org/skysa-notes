/** Stops what was started; idempotent, and harmless once it has run. */
export type Cancel = () => void;

/** Runs `run` after `ms`, and hands back the way not to. */
export type SetTimer = (run: () => void, ms: number) => Cancel;

/** Runs `run` once, `ms` from now. */
export const setTimer: SetTimer = (run, ms) => {
	const id = setTimeout(run, ms);
	return () => {
		clearTimeout(id);
	};
};

/** Runs `run` every `ms` until cancelled. */
export const every: SetTimer = (run, ms) => {
	const id = setInterval(run, ms);
	return () => {
		clearInterval(id);
	};
};

/** Settles `ms` from now. */
export const sleep = (ms: number): Promise<void> =>
	new Promise((resolve) => {
		setTimeout(resolve, ms);
	});

/** Runs `run` as soon as the task that called this has finished. */
export const afterThis = (run: () => void): void => {
	queueMicrotask(run);
};

/** Runs `run` before the next frame is painted. */
export const nextFrame = (
	run: () => void,
	win: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'> = window
): Cancel => {
	const id = win.requestAnimationFrame(() => {
		run();
	});
	return () => {
		win.cancelAnimationFrame(id);
	};
};

/**
 * Run `run` once the page has nothing else to do, or soon where the browser
 * cannot say (Safari has no `requestIdleCallback`); and the way not to.
 */
export const whenIdle = (run: () => void): Cancel => {
	if (typeof requestIdleCallback === 'function') {
		const id = requestIdleCallback(run, { timeout: 2000 });
		return () => {
			cancelIdleCallback(id);
		};
	}
	const id = setTimeout(run, 50);
	return () => {
		clearTimeout(id);
	};
};

/**
 * Settles in a task of its own, so whatever is waiting — a key, a frame — goes
 * first. A message rather than `setTimeout(0)`, which browsers hold back to
 * 4 ms once timeouts have nested five deep: work of a hundred slices would
 * spend half as long again doing nothing.
 */
export const nextTask = (): Promise<void> =>
	new Promise((resolve) => {
		const { port1, port2 } = new MessageChannel();
		port1.addEventListener(
			'message',
			() => {
				port1.close();
				resolve();
			},
			{ once: true }
		);
		port1.start();
		port2.postMessage(null);
	});
