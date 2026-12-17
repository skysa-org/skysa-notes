import { cell } from '@skysa/storage';
import {
	type ReactNode,
	type RefObject,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react';

import { t } from '../../i18n/t.js';
import { every } from '../../lib/timers.js';
import { BROWSER_DEVICE_LOCK, type DeviceLock } from '../../secrets/deviceLock.js';
import type { SecretsLock } from '../../secrets/lock.js';
import { useDb } from '../../store/database.js';
import type { NotesDatabase, UnlockKind } from '../../store/db.js';
import {
	enrolment,
	type EnteredKind,
	FREE_TRIES,
	isAcceptedUnlock,
	type Unlock,
	unlockKeys,
	type UnlockResult,
} from '../../store/secretKeys.js';
import { Dialog, DialogActions, DialogOption, DialogOptions } from '../ui/Dialog.js';
import { type Entered, NOTHING_ENTERED, UnlockEntry, unlockOf } from './UnlockEntry.js';

/**
 * Unlocking this device's secrets for a source (docs/ARCHITECTURE.md §7,
 * "Secrets in a note"): its pattern, PIN or password, tried against the keys
 * the device holds. A wrong try says so, the last few say how many are left,
 * one too soon after the fifth waits, and the tenth leaves the recovery key.
 * Or the device's own lock, which counts its own tries, asked as soon as the
 * form is: Unlock pressed only to be asked was a tap for nothing (the owner,
 * 2026-10-15). Where it does not answer, Try again is the answer, and the
 * recovery key is offered beside it, since a passkey deleted and one refused
 * look the same from here.
 * Where the unlock was changed in another tab since the form was shown, the
 * form for the new one takes its place, and says so.
 *
 * `UnlockForm` is the asking; `UnlockDialog` asks it over everything, for a
 * secret revealed while the device was locked. The setup dialog asks it within
 * its own steps.
 */

export interface UnlockFormProps {
	connectionId: string;
	kind: UnlockKind;
	lock: SecretsLock;
	onUnlocked: () => void;
	/** The device's copy is gone: only the recovery key is left. */
	onRecovery: () => void;
	now?: () => number;
	/** How the device's own lock is asked, where that is how it unlocks. */
	deviceLock?: DeviceLock;
	/** Buttons of the step the form is in, in its row before Unlock. */
	extra?: ReactNode;
	/**
	 * Told once the device's own lock, asked as the form is drawn, has said
	 * anything but yes: a dialog that is only this form is drawn then, and not
	 * before, so a yes asks nothing of the user but what the lock asked.
	 */
	onAsked?: () => void;
}

type Gone = 'forgotten' | 'none' | 'changed';

type Said =
	| Readonly<{ kind: 'nothing' }>
	/** The try itself failed: the device's storage, not the unlock. */
	| Readonly<{ kind: 'failed' }>
	| Readonly<{ kind: 'wrong'; left: number }>
	/** The device's own lock did not answer. */
	| Readonly<{ kind: 'unanswered' }>
	| Readonly<{ kind: 'gone'; why: Gone }>;

/** What each way of asking is given beside the form's own props. */
interface Asking {
	/** Shown in place of the form given, as the unlock changed: it says so until a try says more. */
	readonly moved: boolean;
	/** A try found the device unlocks with `kind` now. */
	readonly onOtherWay: (kind: UnlockKind) => void;
}

/** Whether to say the unlock was just changed: until a try says something else. */
const changedNow = (moved: boolean, said: Said): boolean => moved && said.kind === 'nothing';

const ASK: Readonly<Record<EnteredKind, 'pattern' | 'pin' | 'password'>> = {
	pattern: 'pattern',
	pin: 'pin',
	password: 'password',
};

/** The keys gone from the device, or no longer opened by its lock: the recovery key is what is left. */
const GoneForm = ({
	why,
	onRecovery,
	extra,
}: {
	why: Gone;
	onRecovery: () => void;
	extra: ReactNode;
}) => (
	<div className="unlock-form">
		<p role="alert">{t(`secrets.unlock.${why}`)}</p>
		<DialogActions
			primary={
				<button type="button" className="primary" onClick={onRecovery}>
					{t('secrets.unlock.useRecovery')}
				</button>
			}
		>
			{extra}
		</DialogActions>
	</div>
);

/**
 * What the device's own lock answers, tried against the keys. The prompt is
 * the app's own, so the page hidden behind it does not lock.
 */
const answered = async (
	database: NotesDatabase,
	connectionId: string,
	lock: SecretsLock,
	deviceLock: DeviceLock
): Promise<UnlockResult | 'unanswered'> => {
	const found = await enrolment(database, connectionId);
	if (found === undefined) return { status: 'none' };
	if (found.unlock !== 'device') return { status: 'otherWay', unlock: found.unlock };
	const { device } = found;
	if (device === undefined) return { status: 'changed' };
	const answer = await lock.prompting(() =>
		deviceLock.answer(device.credentialId, new Uint8Array(device.salt))
	);
	if (answer === 'refused') return 'unanswered';
	// A passkey that answers and gives nothing for the salt cannot open the keys.
	if (answer === 'unsupported') return { status: 'changed' };
	try {
		return await unlockKeys(database, connectionId, { kind: 'device', ...device, answer });
	} finally {
		answer.fill(0);
	}
};

const DeviceUnlockForm = ({
	connectionId,
	lock,
	onUnlocked,
	onRecovery,
	deviceLock,
	moved,
	onOtherWay,
	extra,
	onAsked,
}: Omit<UnlockFormProps, 'kind' | 'now' | 'deviceLock'> & Asking & { deviceLock: DeviceLock }) => {
	const database = useDb();
	const askId = useId();
	const [busy, setBusy] = useState(false);
	const [said, setSaid] = useState<Said>({ kind: 'nothing' });

	const attempt = async () => {
		if (busy) return;
		setBusy(true);
		setSaid({ kind: 'nothing' });
		const result = await answered(database, connectionId, lock, deviceLock).catch(
			() => undefined
		);
		setBusy(false);
		if (result !== 'unanswered' && result?.status === 'unlocked') {
			lock.hold(result.keys);
			onUnlocked();
			return;
		}
		onAsked?.();
		if (result === 'unanswered') {
			setSaid({ kind: 'unanswered' });
			return;
		}
		if (result?.status === 'none' || result?.status === 'changed') {
			setSaid({ kind: 'gone', why: result.status });
			return;
		}
		if (result?.status === 'otherWay') {
			// Another passkey, made in another tab, as well: the next try asks it.
			onOtherWay(result.unlock);
			return;
		}
		setSaid({ kind: 'failed' });
	};

	// Asked as the form is drawn, once: a strict mode's second mount is the same
	// form, and asks nothing more.
	const asked = useRef(false);
	useEffect(() => {
		if (asked.current) return;
		asked.current = true;
		void attempt();
		// eslint-disable-next-line react-hooks/exhaustive-deps -- asked once as the form is drawn; a later attempt is the button’s, not a change of what it closes over
	}, []);
	// A try that came to nothing is tried again, not unlocked as if for the first time.
	const again = said.kind === 'unanswered' || said.kind === 'failed';

	if (said.kind === 'gone')
		return <GoneForm why={said.why} onRecovery={onRecovery} extra={extra} />;

	return (
		<form
			className="unlock-form unlock-device"
			onSubmit={(event) => {
				event.preventDefault();
				void attempt();
			}}
		>
			{/* Where the lock did not answer, that is what is said, in place of
			    what is asked: the dialog is often drawn only then. */}
			<p id={askId}>
				{said.kind === 'unanswered'
					? t('secrets.unlock.unanswered')
					: t('secrets.unlock.device')}
			</p>
			<div className="secrets-said" role="status">
				{changedNow(moved, said) && <p>{t('secrets.unlock.otherWay')}</p>}
				{said.kind === 'failed' && <p>{t('secrets.failed')}</p>}
			</div>
			{/* The other way in, on a line of its own: the row is Try again's. */}
			{said.kind === 'unanswered' && (
				<DialogOptions>
					<DialogOption onClick={onRecovery}>
						{t('secrets.unlock.useRecovery')}
					</DialogOption>
				</DialogOptions>
			)}
			<DialogActions
				primary={
					<button
						type="submit"
						className="primary"
						disabled={busy}
						aria-describedby={askId}
					>
						{again ? t('common.tryAgain') : t('secrets.unlock.unlock')}
					</button>
				}
			>
				{extra}
			</DialogActions>
		</form>
	);
};

interface Countdown {
	readonly subscribe: (changed: () => void) => () => void;
	readonly current: () => number;
}

const NO_COUNTDOWN: Countdown = { subscribe: () => () => undefined, current: () => 0 };

const countdownTo = (until: number, now: () => number): Countdown => {
	const left = () => Math.max(0, Math.ceil((until - now()) / 1000));
	const seconds = cell<number | undefined>(undefined);
	const current = () => {
		seconds.current ??= left();
		return seconds.current;
	};
	return {
		current,
		subscribe: (changed) => {
			if (current() === 0) return () => undefined;
			const stop = every(() => {
				const next = left();
				if (next !== seconds.current) {
					seconds.current = next;
					changed();
				}
				if (next === 0) stop();
			}, 250);
			return stop;
		},
	};
};

/** Whole seconds until `until`, counted down while there are any. */
const useSecondsUntil = (until: number | undefined, now: () => number): number => {
	const countdown = useMemo(
		() => (until === undefined ? NO_COUNTDOWN : countdownTo(until, now)),
		[until, now]
	);
	return useSyncExternalStore(countdown.subscribe, countdown.current);
};

export const UnlockForm = ({
	kind,
	now = Date.now,
	deviceLock = BROWSER_DEVICE_LOCK,
	...form
}: UnlockFormProps) => {
	// The unlock a try found the device has now, for as long as `kind` is
	// still what the form was given.
	const [found, setFound] = useState<Readonly<{ given: UnlockKind; to: UnlockKind }>>();
	const moved = found?.given === kind;
	const shown = moved ? found.to : kind;
	const asking: Asking = {
		moved,
		onOtherWay: (to) => {
			setFound({ given: kind, to });
		},
	};
	return shown === 'device' ? (
		<DeviceUnlockForm key={shown} {...form} {...asking} deviceLock={deviceLock} />
	) : (
		<EnteredUnlockForm key={shown} {...form} {...asking} kind={shown} now={now} />
	);
};

const EnteredUnlockForm = ({
	connectionId,
	kind,
	lock,
	onUnlocked,
	onRecovery,
	now,
	moved,
	onOtherWay,
	extra,
}: Omit<UnlockFormProps, 'kind' | 'now' | 'deviceLock'> &
	Asking & {
		kind: EnteredKind;
		now: () => number;
	}) => {
	const database = useDb();
	const askId = useId();
	const [entered, setEntered] = useState<Entered>(NOTHING_ENTERED);
	const [busy, setBusy] = useState(false);
	const [said, setSaid] = useState<Said>({ kind: 'nothing' });
	const [waitUntil, setWaitUntil] = useState<number | undefined>(undefined);
	const seconds = useSecondsUntil(waitUntil, now);
	const ready = (unlock: Unlock) => isAcceptedUnlock(unlock) && !busy && seconds === 0;

	const attempt = async (unlock: Unlock = unlockOf(kind, entered)) => {
		if (!ready(unlock)) return;
		setBusy(true);
		const result = await unlockKeys(database, connectionId, unlock, now()).catch(
			() => undefined
		);
		setBusy(false);
		setEntered(NOTHING_ENTERED);
		if (result === undefined) {
			setSaid({ kind: 'failed' });
			return;
		}
		if (result.status === 'unlocked') {
			lock.hold(result.keys);
			onUnlocked();
			return;
		}
		if (result.status === 'wait') {
			setWaitUntil(result.until);
			return;
		}
		if (result.status === 'wrong') {
			setSaid({ kind: 'wrong', left: result.triesLeft });
			setWaitUntil(result.waitUntil);
			return;
		}
		if (result.status === 'otherWay') {
			onOtherWay(result.unlock);
			return;
		}
		setSaid({ kind: 'gone', why: result.status });
	};

	if (said.kind === 'gone')
		return <GoneForm why={said.why} onRecovery={onRecovery} extra={extra} />;

	return (
		<form
			className="unlock-form"
			onSubmit={(event) => {
				event.preventDefault();
				void attempt();
			}}
		>
			<p id={askId}>{t(`secrets.unlock.${ASK[kind]}`)}</p>
			<UnlockEntry
				kind={kind}
				entered={entered}
				onChange={setEntered}
				onDrawn={(drawn) => {
					// Let go of, a pattern is tried, as a phone's lock screen does.
					void attempt(unlockOf(kind, drawn));
				}}
				disabled={busy || seconds > 0}
				describedBy={askId}
			/>
			<div className="secrets-said" role="status">
				{changedNow(moved, said) && <p>{t('secrets.unlock.otherWay')}</p>}
				{said.kind === 'failed' && <p>{t('secrets.failed')}</p>}
				{said.kind === 'wrong' && <p>{t('secrets.unlock.wrong')}</p>}
				{said.kind === 'wrong' && said.left <= FREE_TRIES && (
					<p>{t('secrets.unlock.left', { count: said.left })}</p>
				)}
				{seconds > 0 && <p>{t('secrets.unlock.wait', { count: seconds })}</p>}
			</div>
			<DialogActions
				primary={
					<button
						type="submit"
						className="primary"
						disabled={!ready(unlockOf(kind, entered))}
					>
						{t('secrets.unlock.unlock')}
					</button>
				}
			>
				{extra}
			</DialogActions>
		</form>
	);
};

export interface UnlockDialogProps extends Omit<UnlockFormProps, 'onUnlocked' | 'onRecovery'> {
	/** In place of "Unlock vault": where which source's vault it is needs saying. */
	title?: string;
	onUnlocked: () => void;
	onRecovery: () => void;
	onCancel: () => void;
	returnFocus?: RefObject<HTMLElement | null>;
}

export const UnlockDialog = ({
	title = t('secrets.unlock.title'),
	onCancel,
	returnFocus,
	...form
}: UnlockDialogProps) => {
	// The device's own lock is asked with nothing drawn: the dialog is drawn
	// once it says anything but yes, and never where it unlocks.
	const [asked, setAsked] = useState(form.kind !== 'device');
	return (
		<Dialog
			title={title}
			className="secrets-dialog"
			onClose={onCancel}
			returnFocus={returnFocus}
			hidden={!asked}
		>
			<UnlockForm
				{...form}
				onAsked={() => {
					setAsked(true);
				}}
			/>
		</Dialog>
	);
};
