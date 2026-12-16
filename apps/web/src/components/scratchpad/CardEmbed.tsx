import { classifyHref, drawsFromData, fileKind, type PreviewEmbed } from '@skysa/core';
import {
	createContext,
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useContext,
	useMemo,
	useState,
	useSyncExternalStore,
} from 'react';

import {
	type AttachmentHost,
	NO_ATTACHMENTS,
	type PictureSize,
	type Shown,
} from '../../editor/features/attachments/attachHost.js';
import { useOnLeave, useSubscription } from '../../hooks/useHeld.js';
import { useLastDrawn } from '../../hooks/useLastDrawn.js';
import { useOnElement } from '../../hooks/useOnElement.js';
import { t } from '../../i18n/t.js';
import { createRequest, type Request, type Requested } from '../../lib/request.js';
import type { NoteRecord } from '../../store/db.js';
import { useNoteAttachments } from '../attachments/noteAttachments.js';
import { FILE_ICONS, Icon } from '../ui/icons.js';

/**
 * A picture or a file's chip on a scratch card (docs/ARCHITECTURE.md §7, "The
 * scratchpad"), where it is in the note and as the editor draws it: the
 * picture itself, got as the editor gets it, and the chip with its file's
 * icon and name. A picture not shown — not got yet, or not to be got — is its
 * words, in the room it will take while it is coming (`Room`).
 */

/**
 * Where a card's pictures are got from, and the note their links are relative
 * to, which names what is remembered of them (`sizesRead`): `CardFiles` says,
 * and a test may.
 */
export const CardHost = createContext<Readonly<{ host: AttachmentHost; note?: string }>>({
	host: NO_ATTACHMENTS,
});

/**
 * Where a card's pictures are got from: the files beside its note, as its
 * editor gets them (`useNoteAttachments`) — from the device, and otherwise
 * downloaded, but a large one only when asked to, which a card never does.
 * Only around a card with a picture in it.
 */
export const CardFiles = ({ note, children }: { note: NoteRecord; children: ReactNode }) => {
	const host = useNoteAttachments(note);
	const { connectionId, path } = note;
	const source = useMemo(
		() => ({ host, note: `${connectionId}\u0000${path}` }),
		[host, connectionId, path]
	);
	return <CardHost.Provider value={source}>{children}</CardHost.Provider>;
};

/**
 * Pictures' sizes read this session, by note and link, so a card drawn again —
 * the scratchpad come back to, a line edited — holds its rooms from its first
 * frame, rather than once a read has answered. A few hundred bytes for a wall.
 */
const sizesRead = new Map<string, PictureSize>();

const SIZES_KEPT = 2000;

const remember = (key: string, size: PictureSize) => {
	sizesRead.delete(key);
	sizesRead.set(key, size);
	const oldest = sizesRead.size > SIZES_KEPT ? sizesRead.keys().next().value : undefined;
	if (oldest !== undefined) sizesRead.delete(oldest);
};

/** Whether `element` has been on screen: a picture is got only then, as in the editor. */
const useSeen = (element: Element | null): boolean => {
	// Where nothing can say so, as soon as it is drawn.
	const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
	useOnElement(
		element,
		(watched) => {
			if (seen) return undefined;
			const observer = new IntersectionObserver((entries) => {
				if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
			});
			observer.observe(watched);
			return () => {
				observer.disconnect();
			};
		},
		{ keys: [seen] }
	);
	return seen;
};

const rememberAt = (place: RefObject<string | undefined>, size: PictureSize): void => {
	if (place.current !== undefined) remember(place.current, size);
};

const NOTHING_ASKED: Requested<never> = { state: 'asking' };

const NOT_ASKED: Request<never> = {
	subscribe: () => () => undefined,
	current: () => NOTHING_ASKED,
	again: () => undefined,
};

const releaseShown = (shown: Shown): void => {
	if (shown.state === 'ready') shown.release();
};

/** A card's picture: what it is drawn from, and how large it is. */
interface CardPictureAt {
	/** Once it is on screen and got; nothing until then, or where it cannot be. */
	readonly url: string | undefined;
	/** Its own size, where this device has read it before (`AttachmentHost.size`, `sizesRead`). */
	readonly size: PictureSize | undefined;
	/** Not coming now: it was asked for, and the answer was why not. */
	readonly gone: boolean;
}

/**
 * The picture at `src`, as a card draws it: the thumb, a copy no larger than
 * the card ever draws it (#276), got once it is on screen. Its size is asked
 * for as soon as the card is drawn, seen or not. One that is not got is asked
 * for again when what links resolve to may have changed — a file arrived with
 * a pull, the network came back — and one that is, is let go of with the card.
 */
const usePicture = (src: string, element: Element | null): CardPictureAt => {
	const { host, note } = useContext(CardHost);
	const seen = useSeen(element);
	const kind = classifyHref(src);
	const key = note === undefined || kind !== 'relative' ? undefined : `${note}\u0000${src}`;
	const [remembered] = useState(() => {
		const size = key === undefined ? undefined : sizesRead.get(key);
		return size === undefined ? undefined : { src, size };
	});
	const direct = kind === 'https' || kind === 'data';
	const relative = kind === 'relative';
	const place = useLastDrawn(key);
	const sizeRequest = useMemo(
		() =>
			relative
				? createRequest(async (signal) => {
						const size = await host.size(src).catch(() => undefined);
						if (size !== undefined && !signal.aborted) rememberAt(place, size);
						return size;
					})
				: NOT_ASKED,
		[host, src, relative, place]
	);
	const thumbRequest = useMemo(
		() =>
			relative && seen
				? createRequest(
						async (signal): Promise<Shown> => {
							const shown = await host
								.show(src, { signal, fit: 'thumb' })
								.catch((): Shown => ({ state: 'failed' }));
							if (
								!signal.aborted &&
								shown.state === 'ready' &&
								shown.width !== undefined &&
								shown.height !== undefined
							) {
								rememberAt(place, { width: shown.width, height: shown.height });
							}
							return shown;
						},
						{ release: releaseShown }
					)
				: NOT_ASKED,
		[host, src, relative, seen, place]
	);
	const asked = useSyncExternalStore(sizeRequest.subscribe, sizeRequest.current);
	const thumb = useSyncExternalStore(thumbRequest.subscribe, thumbRequest.current);
	const answer = thumb.state === 'answered' ? thumb.value : undefined;
	const url = direct ? src : answer?.state === 'ready' ? answer.url : undefined;
	useSubscription(url === undefined ? host.changed : undefined, thumbRequest.again);
	const size = asked.state === 'answered' ? asked.value : undefined;
	const known = useLastDrawn({ size, shown: answer?.state === 'ready' ? answer : undefined });
	useOnLeave(undefined, () => {
		const { size: read, shown } = known.current;
		if (read !== undefined) rememberAt(place, read);
		if (shown?.width !== undefined && shown.height !== undefined) {
			rememberAt(place, { width: shown.width, height: shown.height });
		}
	});
	return {
		url,
		size: size ?? (remembered?.src === src ? remembered.size : undefined),
		gone: answer !== undefined && answer.state !== 'ready' && answer.state !== 'aborted',
	};
};

/**
 * The room a picture takes in a card, held from the card's first drawing so
 * the wall places the card at the height it will have, and does not place it
 * again when the picture arrives: as large as it is drawn, where this device
 * has read its size before — as wide as it is, or the card, and no taller
 * than the card draws any picture — and else that tallest, the picture drawn
 * inside it at its size or smaller, for as long as the card is drawn. A size
 * said only as the picture comes is not taken: copies are made one at a time,
 * so on a wall seen for the first time pictures come one by one, and each
 * would place the wall again. The next time, the room is the picture's own.
 */
type Room = Readonly<{ size: PictureSize }> | 'tallest';

const roomStyle = (room: Room): (CSSProperties & Record<`--${string}`, string>) | undefined =>
	room === 'tallest'
		? undefined
		: {
				'--card-picture-width': `${String(room.size.width)}px`,
				'--card-picture-ratio': `${String(room.size.width)} / ${String(room.size.height)}`,
			};

type Embedded<Kind extends PreviewEmbed['kind']> = Extract<PreviewEmbed, { kind: Kind }>;

/**
 * A picture, drawn whole at the card's width at most; its words until it is,
 * in the room it will take (`Room`) while it is coming.
 */
const CardPicture = ({ embed, words }: { embed: Embedded<'image'>; words: string }) => {
	const [element, setElement] = useState<HTMLSpanElement | null>(null);
	const { url, size, gone } = usePicture(embed.src, element);
	const [broken, setBroken] = useState<string>();
	const drawn = url !== undefined && broken !== url;
	const failed = url !== undefined && broken === url;
	// One from beside the note, while it comes and once it has; none once it
	// will not. None for one from the web, or an SVG, drawn from what it is at
	// once: those come as they come, and an SVG's size is never kept.
	const coming =
		classifyHref(embed.src) === 'relative' && !drawsFromData(embed.src) && !gone && !failed;
	const room: Room | undefined = !coming ? undefined : size === undefined ? 'tallest' : { size };
	return (
		<span
			ref={setElement}
			className="scratch-card-picture"
			data-state={drawn ? 'ready' : undefined}
			data-room={room === undefined ? undefined : room === 'tallest' ? 'tallest' : 'sized'}
			style={room === undefined ? undefined : roomStyle(room)}
		>
			{drawn ? (
				<img
					src={url}
					alt={embed.alt}
					decoding="async"
					referrerPolicy="no-referrer"
					onError={() => {
						setBroken(url);
					}}
				/>
			) : (
				words.trim() || t('scratchpad.card.picture')
			)}
		</span>
	);
};

/** A file's chip: its kind's icon and its name. */
const CardChip = ({ embed }: { embed: Embedded<'file'> }) => (
	<span className="attachment-chip scratch-card-chip">
		<span className="attachment-icon" aria-hidden="true">
			<Icon name={FILE_ICONS[fileKind(embed.fileName)]} />
		</span>
		<span className="attachment-name">{embed.name}</span>
	</span>
);

/**
 * A secret, closed, as the note shows one: nothing of it but that it is one,
 * and what its fence calls it, if anything.
 */
const CardSecret = ({ embed }: { embed: Embedded<'secret'> }) => (
	<span className="attachment-chip scratch-card-chip scratch-card-secret">
		<span className="attachment-icon" aria-hidden="true">
			<Icon name="lock" />
		</span>
		<span className="attachment-name">{embed.label ?? t('editor.secret.label')}</span>
	</span>
);

/** A picture, a chip or a secret in a card's line, where `words` is what it says. */
export const CardEmbed = ({ embed, words }: { embed: PreviewEmbed; words: string }) => {
	switch (embed.kind) {
		case 'image':
			return <CardPicture embed={embed} words={words} />;
		case 'file':
			return <CardChip embed={embed} />;
		case 'secret':
			return <CardSecret embed={embed} />;
	}
};

/** Whether any of a card's lines has a picture in it, and so needs its files. */
export const hasPictures = (lines: readonly { runs: readonly { embed?: PreviewEmbed }[] }[]) =>
	lines.some((line) => line.runs.some((run) => run.embed?.kind === 'image'));
