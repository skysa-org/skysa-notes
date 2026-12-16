import '../src/jitless.js';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { type ChannelWindow, openChannel } from '../src/fill/channel.js';
import { createFileCleanup } from '../src/store/fileCleanup.js';
import { freshDatabase } from './support/db.js';

afterEach(() => {
	vi.useRealTimers();
});

describe('the timers a store arms when it is given none', () => {
	it('arm the file cleanup on leaving a note and call it off on opening it again', () => {
		vi.useFakeTimers();
		const cleanup = createFileCleanup({ db: freshDatabase(), delay: 1000 });

		cleanup.left('note-1', 'dropbox-1', ['Work/a.png']);
		expect(vi.getTimerCount()).toBe(1);

		cleanup.opened('note-1');
		expect(vi.getTimerCount()).toBe(0);
	});

	it('call off the file cleanup that is waiting when the note is left again', () => {
		vi.useFakeTimers();
		const cleanup = createFileCleanup({ db: freshDatabase(), delay: 1000 });

		cleanup.left('note-1', 'dropbox-1', ['Work/a.png']);
		cleanup.left('note-1', 'dropbox-1', ['Work/b.png']);

		expect(vi.getTimerCount()).toBe(1);
	});

	it('say the fill window is waiting once the slow time has passed', () => {
		vi.useFakeTimers();
		const win: ChannelWindow = {
			opener: { postMessage: vi.fn(), closed: false },
			location: { origin: 'https://notes.example' },
			addEventListener: () => undefined,
		};
		const channel = openChannel(win, { slowMs: 500 });

		vi.advanceTimersByTime(499);
		expect(channel.current()).toEqual({ state: 'waiting', slow: false });

		vi.advanceTimersByTime(1);
		expect(channel.current()).toEqual({ state: 'waiting', slow: true });
	});
});
