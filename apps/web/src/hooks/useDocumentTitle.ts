import { useEffect } from 'react';

/** Names the tab `title` after a draw in which it changed. */
export const useDocumentTitle = (title: string): void => {
	useEffect(() => {
		// eslint-disable-next-line functional/immutable-data -- the tab’s name is document.title, which only an assignment sets
		document.title = title;
	}, [title]);
};
