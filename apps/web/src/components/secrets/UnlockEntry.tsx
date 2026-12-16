import { useId, useRef, useState } from 'react';

import { useFocusOn } from '../../hooks/useFocusOn.js';
import { t } from '../../i18n/t.js';
import { type EnteredKind, type EnteredUnlock, isAcceptedUnlock } from '../../store/secretKeys.js';
import { DialogActions } from '../ui/Dialog.js';
import { PatternGrid } from './PatternGrid.js';

/**
 * How this device unlocks the vault, as it is entered (docs/ARCHITECTURE.md §7,
 * "Secrets in a note"): a pattern on a grid of dots, a PIN or a password.
 * `UnlockEntry` takes one; `ChooseUnlock` has one chosen, entered twice, or
 * the device's own lock chosen, where it is offered, which is entered nowhere.
 */

/** What has been entered so far, of whichever kind. */
export interface Entered {
	readonly dots: readonly number[];
	readonly text: string;
}

export const NOTHING_ENTERED: Entered = { dots: [], text: '' };

export const unlockOf = (kind: EnteredKind, entered: Entered): EnteredUnlock => {
	if (kind === 'pattern') return { kind, dots: entered.dots };
	if (kind === 'pin') return { kind, digits: entered.text };
	return { kind, text: entered.text };
};

const sameUnlock = (a: EnteredUnlock, b: EnteredUnlock): boolean =>
	JSON.stringify(a) === JSON.stringify(b);

export interface UnlockEntryProps {
	kind: EnteredKind;
	entered: Entered;
	onChange: (entered: Entered) => void;
	/** A drawn pattern let go of, which is a pattern entered: as drawn, which may not be rendered yet. */
	onDrawn?: (entered: Entered) => void;
	disabled?: boolean;
	/** Ids of what says what to enter, for the field to be described by. */
	describedBy?: string;
}

/**
 * The field for one kind. The browser is asked to keep none of it, with
 * `autocomplete="off"` and the marks the common password managers read; most
 * browsers offer to save a password field anyway, and that is the user's to
 * refuse. Saved, it unlocks nothing anywhere else: what it unlocks is sealed in
 * this device's storage, and never leaves it.
 */
export const UnlockEntry = ({
	kind,
	entered,
	onChange,
	onDrawn,
	disabled = false,
	describedBy,
}: UnlockEntryProps) => {
	const field = useRef<HTMLInputElement>(null);
	const pattern = useRef<HTMLDivElement>(null);
	// The field is what was asked for, so the typing goes in it, or the drawing
	// starts from its first dot (`NewFolderField`, in `sidebar/NotebookFields.tsx`,
	// says why this is not `autoFocus`).
	useFocusOn(
		undefined,
		() => field.current ?? pattern.current?.querySelector<HTMLElement>('[data-dot]')
	);
	if (kind === 'pattern') {
		return (
			<div ref={pattern} className="unlock-pattern">
				<PatternGrid
					dots={entered.dots}
					disabled={disabled}
					onChange={(dots) => {
						onChange({ ...entered, dots });
					}}
					onDrawn={(dots) => {
						onDrawn?.({ ...entered, dots });
					}}
				/>
				<button
					type="button"
					disabled={disabled || entered.dots.length === 0}
					onClick={() => {
						onChange({ ...entered, dots: [] });
					}}
				>
					{t('secrets.pattern.clear')}
				</button>
			</div>
		);
	}
	return (
		<input
			ref={field}
			className="unlock-field"
			type="password"
			inputMode={kind === 'pin' ? 'numeric' : undefined}
			autoComplete="off"
			autoCapitalize="off"
			autoCorrect="off"
			spellCheck={false}
			data-1p-ignore=""
			data-lpignore="true"
			aria-label={kind === 'pin' ? t('secrets.pinLabel') : t('secrets.passwordLabel')}
			aria-describedby={describedBy}
			disabled={disabled}
			value={entered.text}
			onChange={(event) => {
				onChange({ ...entered, text: event.target.value });
			}}
		/>
	);
};

const ASK: Readonly<Record<EnteredKind, 'drawPattern' | 'typePin' | 'typePassword'>> = {
	pattern: 'drawPattern',
	pin: 'typePin',
	password: 'typePassword',
};

const ENTERED_KINDS: readonly EnteredKind[] = ['pattern', 'pin', 'password'];

/** The kinds to choose from, one of them chosen. */
const Kinds = ({
	kinds,
	kind,
	busy,
	onKind,
}: {
	kinds: readonly (EnteredKind | 'device')[];
	kind: EnteredKind | 'device';
	busy: boolean;
	onKind: (kind: EnteredKind | 'device') => void;
}) => (
	<div className="unlock-kinds" role="radiogroup" aria-label={t('secrets.choose.title')}>
		{kinds.map((each) => (
			<button
				key={each}
				type="button"
				role="radio"
				aria-checked={kind === each}
				disabled={busy}
				onClick={() => {
					onKind(each);
				}}
			>
				{t(`secrets.choose.${each}`)}
			</button>
		))}
	</div>
);

/** What was chosen: an unlock entered the same way twice, or the device's own lock. */
export type Chosen = EnteredUnlock | Readonly<{ kind: 'device' }>;

export interface ChooseUnlockProps {
	onChosen: (chosen: Chosen) => void;
	/** Whether the device's own lock is offered (`secrets/deviceLock.ts`). */
	device?: boolean;
	busy?: boolean;
	/** What is said where the choosing went wrong after it was made. */
	error?: string;
}

/** Which kind, then the unlock, then the same again; or the device's own lock, as it is. */
export const ChooseUnlock = ({
	onChosen,
	device = false,
	busy = false,
	error,
}: ChooseUnlockProps) => {
	const askId = useId();
	const [chosen, setKind] = useState<EnteredKind | 'device'>('pin');
	// Not offered after all, as making the passkey found: the PIN, as at first.
	const kind = chosen === 'device' && !device ? 'pin' : chosen;
	const [entered, setEntered] = useState<Entered>(NOTHING_ENTERED);
	const [first, setFirst] = useState<EnteredUnlock | null>(null);
	const [mismatch, setMismatch] = useState(false);
	const kinds = device ? [...ENTERED_KINDS, 'device' as const] : ENTERED_KINDS;
	const choose = (each: EnteredKind | 'device') => {
		setKind(each);
		setEntered(NOTHING_ENTERED);
		setFirst(null);
		setMismatch(false);
	};

	if (kind === 'device') {
		return (
			<form
				className="choose-unlock"
				onSubmit={(event) => {
					event.preventDefault();
					if (!busy) onChosen({ kind });
				}}
			>
				<Kinds kinds={kinds} kind={kind} busy={busy} onKind={choose} />
				<p id={askId}>{t('secrets.choose.useDevice')}</p>
				{error !== undefined && (
					<p className="secrets-error" role="alert">
						{error}
					</p>
				)}
				<DialogActions
					primary={
						<button
							type="submit"
							className="primary"
							disabled={busy}
							aria-describedby={askId}
						>
							{t('secrets.choose.done')}
						</button>
					}
				/>
			</form>
		);
	}

	const unlock = unlockOf(kind, entered);
	const ready = isAcceptedUnlock(unlock) && !busy;

	const next = () => {
		if (!ready) return;
		if (first === null) {
			setFirst(unlock);
			setEntered(NOTHING_ENTERED);
			setMismatch(false);
			return;
		}
		if (!sameUnlock(first, unlock)) {
			setFirst(null);
			setEntered(NOTHING_ENTERED);
			setMismatch(true);
			return;
		}
		onChosen(unlock);
	};

	return (
		<form
			className="choose-unlock"
			onSubmit={(event) => {
				event.preventDefault();
				next();
			}}
		>
			<Kinds kinds={kinds} kind={kind} busy={busy} onKind={choose} />
			<p id={askId}>
				{first === null ? t(`secrets.choose.${ASK[kind]}`) : t('secrets.choose.again')}
			</p>
			<UnlockEntry
				key={`${kind}-${first === null ? 'first' : 'again'}`}
				kind={kind}
				entered={entered}
				onChange={setEntered}
				disabled={busy}
				describedBy={askId}
			/>
			{mismatch && (
				<p className="secrets-error" role="alert">
					{t('secrets.choose.notSame')}
				</p>
			)}
			{error !== undefined && (
				<p className="secrets-error" role="alert">
					{error}
				</p>
			)}
			<DialogActions
				primary={
					<button type="submit" className="primary" disabled={!ready}>
						{first === null ? t('secrets.choose.next') : t('secrets.choose.done')}
					</button>
				}
			/>
		</form>
	);
};
