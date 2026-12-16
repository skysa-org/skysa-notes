import { type RefObject, useEffect, useRef } from 'react';

/** Whether the component is still drawn: true from the first render until it goes. */
export const useDrawn = (): Readonly<RefObject<boolean>> => {
	const drawn = useRef(true);
	useEffect(() => {
		drawn.current = true;
		return () => {
			drawn.current = false;
		};
	}, []);
	return drawn;
};
