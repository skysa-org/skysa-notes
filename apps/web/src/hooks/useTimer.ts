import { cell } from '@skysa/storage';
import { useEffect, useState } from 'react';

import { type Cancel, setTimer } from '../lib/timers.js';
import { useLastDrawn } from './useLastDrawn.js';
import { useStep } from './useStep.js';

/** Calls the latest `run` once `delay` has passed, re-armed when it is defined anew, a numeric delay changes or a key changes; cancelled when it becomes undefined or the component goes. */
export const useTimeout = (
	run: () => void,
	delay: number | (() => number) | undefined,
	keys: readonly unknown[] = []
): void => {
	const latest = useLastDrawn(run);
	useStep(
		() => (delay === undefined ? undefined : true),
		() => {
			const ms = typeof delay === 'function' ? delay() : delay;
			if (ms === undefined) return undefined;
			return setTimer(() => {
				latest.current();
			}, ms);
		},
		[typeof delay === 'number' ? delay : undefined, ...keys],
		false
	);
};

interface Timer {
	readonly arm: (run: () => void, ms: number) => void;
	readonly cancel: () => void;
}

const createTimer = (): Timer => {
	const pending = cell<Cancel | undefined>(undefined);
	const cancel = () => {
		pending.current?.();
		pending.current = undefined;
	};
	const arm = (run: () => void, ms: number) => {
		cancel();
		pending.current = setTimer(() => {
			pending.current = undefined;
			run();
		}, ms);
	};
	return { arm, cancel };
};

/** One component-owned timer with a stable identity: arming cancels the one before, and it is cancelled when the component goes. */
export const useTimer = (): Timer => {
	const [timer] = useState(createTimer);
	useEffect(() => timer.cancel, [timer]);
	return timer;
};
