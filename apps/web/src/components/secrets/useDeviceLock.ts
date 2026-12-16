import { useMemo, useState, useSyncExternalStore } from 'react';

import { createRequest } from '../../lib/request.js';
import { BROWSER_DEVICE_LOCK, type DeviceLock } from '../../secrets/deviceLock.js';

/**
 * The device's own lock, and whether it is offered: asked as the dialog
 * opens, and not offered again once making a passkey found it cannot keep a
 * key in this browser.
 */
export const useDeviceLock = (given: DeviceLock | undefined) => {
	const deviceLock = given ?? BROWSER_DEVICE_LOCK;
	const offering = useMemo(() => createRequest(() => deviceLock.offered()), [deviceLock]);
	const asked = useSyncExternalStore(offering.subscribe, offering.current);
	const [decided, setDecided] = useState<
		Readonly<{ lock: DeviceLock; offered: boolean }> | undefined
	>(undefined);
	const deviceOffered =
		decided?.lock === deviceLock ? decided.offered : asked.state === 'answered' && asked.value;
	const setDeviceOffered = (offered: boolean) => {
		setDecided({ lock: deviceLock, offered });
	};
	return { deviceLock, deviceOffered, setDeviceOffered };
};
