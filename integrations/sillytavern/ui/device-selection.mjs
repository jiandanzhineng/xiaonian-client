export function deviceId(device) {
    return String(device?.id || device?.deviceId || '');
}

export function capabilities(device) {
    return [...new Set([...(device?.capabilities || []), ...(device?.bridgeCapabilities || [])])];
}

export function supports(device, capability) {
    const wanted = capability === 'vibe' ? 'strength' : capability;
    return capabilities(device).some((item) => (item === 'vibe' ? 'strength' : item) === wanted);
}

export function online(device) {
    return device?.connected !== false && device?.online !== false && device?.connection?.controlReady !== false;
}

export function selectDevice(devices, { selectedId = '', defaultDeviceId = '', capability = '' } = {}) {
    const rows = Array.isArray(devices) ? devices : [];
    const usable = (device) => online(device) && (!capability || supports(device, capability));
    if (selectedId) {
        const selected = rows.find((device) => deviceId(device) === selectedId);
        return selected && usable(selected) ? selected : null;
    }
    const preferred = rows.find((device) => deviceId(device) === defaultDeviceId);
    if (preferred && usable(preferred)) return preferred;
    return rows.find(usable) || null;
}
