import { editorViewCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { $ctx } from '@milkdown/kit/utils';

/** The document an editor opened with, whatever has been typed since. */
export const openedDocCtx = $ctx<ProseNode | null, 'skysaOpenedDoc'>(null, 'skysaOpenedDoc');

/** Keeps the document as the view is made, before any event can reach it. */
export const keepOpenedDoc = (ctx: Ctx): void => {
	ctx.use(editorViewCtx).once((view) => {
		ctx.set(openedDocCtx.key, view.state.doc);
	});
};

/** The document as the editor was built, before any edit. */
export const openedDoc = (ctx: Ctx): ProseNode =>
	ctx.get(openedDocCtx.key) ?? ctx.get(editorViewCtx).state.doc;
