import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { whatIsLost } from '../src/editor/rich/adopt.js';
import type * as CreateRichEditor from '../src/editor/rich/createRichEditor.js';
import { RichEditor } from '../src/editor/rich/RichEditor.js';

const beforeReactKnows = vi.hoisted(() => ({ over: Promise.withResolvers<undefined>() }));

vi.mock('../src/editor/rich/createRichEditor.js', async (original) => {
	const real = await original<typeof CreateRichEditor>();
	return {
		...real,
		createRichEditor: (setup: Parameters<typeof real.createRichEditor>[0]) => {
			const editor = real.createRichEditor(setup);
			return {
				create: async () => {
					await editor.create();
					await beforeReactKnows.over.promise;
					return editor;
				},
				destroy: () => editor.destroy(),
			};
		},
	};
});

vi.mock('../src/editor/rich/adopt.js', { spy: true });

const letReactKnow = () => {
	beforeReactKnows.over.resolve(undefined);
};

beforeEach(() => {
	beforeReactKnows.over = Promise.withResolvers<undefined>();
	vi.mocked(whatIsLost).mockClear();
});

const tickedEarly = async (body: string) => {
	const onUserEdit = vi.fn();
	const onUnsupported = vi.fn();
	render(
		<RichEditor noteId="a" body={body} onUserEdit={onUserEdit} onUnsupported={onUnsupported} />
	);
	const [box] = await screen.findAllByRole('checkbox');
	if (box === undefined) throw new Error('no box');
	fireEvent.mouseDown(box);
	expect(onUserEdit).toHaveBeenCalledTimes(1);
	expect(whatIsLost).not.toHaveBeenCalled();

	letReactKnow();
	await waitFor(() => {
		expect(whatIsLost).toHaveBeenCalled();
	});
	return { onUserEdit, onUnsupported };
};

describe('a box ticked before the fidelity check has run', () => {
	it('stays in rich text, with the tick kept', async () => {
		const { onUserEdit, onUnsupported } = await tickedEarly(
			'# List\n\n- [ ] milk\n- [ ] eggs\n'
		);

		expect(onUserEdit).toHaveBeenCalledWith('# List\n\n- [ ] eggs\n- [x] milk\n', '');
		expect(onUnsupported).not.toHaveBeenCalled();
		expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(1);
		expect(whatIsLost).toHaveBeenCalledTimes(1);
	});

	it('still reports what the note as opened would lose', async () => {
		const { onUnsupported } = await tickedEarly(
			'- [ ] [milk][shop]\n\n[shop]: https://example.com\n'
		);

		expect(onUnsupported).toHaveBeenCalledTimes(1);
		expect(onUnsupported).toHaveBeenCalledWith({ type: 'definition', line: 3 });
	});
});
