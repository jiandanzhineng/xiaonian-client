const config = require('./config');
const gatewayClient = require('./gatewayClient');
const deviceRegistry = require('./deviceRegistry');

const LEASE_TTL_MS = 10_000;
const HEARTBEAT_MS = 3_000;
const CLAIM_DEFINITIONS = Object.freeze({
    director: Object.freeze({ leaseId: 'sillytavern-director' }),
    game: Object.freeze({ leaseId: 'sillytavern-game' }),
});

const claims = new Map(Object.entries(CLAIM_DEFINITIONS).map(([owner, definition]) => [owner, {
    owner,
    leaseId: definition.leaseId,
    active: false,
    generation: 0,
    deviceId: '',
    heartbeatTimer: null,
    transitionPromise: null,
}]));
let renewalQueue = Promise.resolve();

function supportsReporting(deviceType) {
    if (!deviceType) return false;
    return deviceRegistry.matchesCapability({ type: deviceType }, 'reporting');
}

function isOnline(device) {
    return device && device.connected !== false;
}

function preferredReportingDevice(devices) {
    const candidates = (Array.isArray(devices) ? devices : []).filter((device) => {
        const id = deviceRegistry.deviceIdOf(device);
        const type = device?.type || device?.deviceType || '';
        return id && isOnline(device) && supportsReporting(type);
    });
    if (config.defaultDeviceId) {
        const preferred = candidates.find((device) => deviceRegistry.deviceIdOf(device) === config.defaultDeviceId);
        if (preferred) return preferred;
    }
    return candidates[0] || null;
}

function claimFor(owner) {
    const claim = claims.get(owner);
    if (!claim) throw new Error(`Unknown realtime reporting owner: ${owner}`);
    return claim;
}

function clearHeartbeat(claim) {
    if (!claim.heartbeatTimer) return;
    clearTimeout(claim.heartbeatTimer);
    claim.heartbeatTimer = null;
}

function enqueue(task) {
    const run = renewalQueue.then(task, task);
    renewalQueue = run.catch(() => false);
    return run;
}

function trackTransition(claim, promise) {
    const tracked = Promise.resolve(promise).finally(() => {
        if (claim.transitionPromise === tracked) claim.transitionPromise = null;
    });
    claim.transitionPromise = tracked;
    return tracked;
}

async function releaseLease(deviceId, leaseId) {
    if (!deviceId) return true;
    const result = await gatewayClient.releaseReportingLease(deviceId, { leaseId }).catch(() => null);
    return result?.ok === true;
}

async function renewClaimLease(owner, generation) {
    const claim = claimFor(owner);
    if (!claim.active || generation !== claim.generation) return false;

    return enqueue(async () => {
        if (!claim.active || generation !== claim.generation) return false;
        const devices = await gatewayClient.getDevices().catch(() => []);
        if (!claim.active || generation !== claim.generation) return false;

        const preferred = preferredReportingDevice(devices);
        const targetId = deviceRegistry.deviceIdOf(preferred);
        if (!targetId) {
            const previousId = claim.deviceId;
            claim.deviceId = '';
            if (previousId) await releaseLease(previousId, claim.leaseId);
            return false;
        }

        if (claim.deviceId && claim.deviceId !== targetId) {
            await releaseLease(claim.deviceId, claim.leaseId);
            claim.deviceId = '';
        }

        const result = await gatewayClient.touchReportingLease(targetId, {
            leaseId: claim.leaseId,
            ttlMs: LEASE_TTL_MS,
        }).catch(() => null);
        if (!claim.active || generation !== claim.generation) {
            await releaseLease(targetId, claim.leaseId);
            return false;
        }
        if (result?.ok !== true) return false;
        claim.deviceId = targetId;
        return true;
    });
}

function scheduleHeartbeat(owner, generation) {
    const claim = claimFor(owner);
    clearHeartbeat(claim);
    if (!claim.active || generation !== claim.generation) return;
    claim.heartbeatTimer = setTimeout(async () => {
        claim.heartbeatTimer = null;
        await renewClaimLease(owner, generation);
        scheduleHeartbeat(owner, generation);
    }, HEARTBEAT_MS);
    claim.heartbeatTimer.unref?.();
}

async function setClaimPinnedFast(owner, active) {
    const claim = claimFor(owner);
    const nextActive = active === true;
    if (claim.active === nextActive) {
        if (claim.transitionPromise) return claim.transitionPromise;
        return nextActive ? Boolean(claim.deviceId) : true;
    }

    const generation = ++claim.generation;
    claim.active = nextActive;
    clearHeartbeat(claim);

    if (claim.active) {
        return trackTransition(claim, (async () => {
            const acquired = await renewClaimLease(owner, generation);
            scheduleHeartbeat(owner, generation);
            return acquired;
        })());
    }

    return trackTransition(claim, enqueue(async () => {
        const targetId = claim.deviceId;
        claim.deviceId = '';
        return releaseLease(targetId, claim.leaseId);
    }));
}

function setDirectorPinnedFast(active) {
    return setClaimPinnedFast('director', active);
}

function setSessionPinnedFast(active) {
    return setClaimPinnedFast('game', active);
}

function getStatus() {
    return Object.fromEntries(Array.from(claims.entries()).map(([owner, claim]) => [owner, {
        active: claim.active,
        deviceId: claim.deviceId,
        leaseId: claim.leaseId,
    }]));
}

async function shutdown() {
    const results = await Promise.all(Array.from(claims.keys()).map((owner) => setClaimPinnedFast(owner, false)));
    const drained = await renewalQueue.catch(() => false);
    return results.every(Boolean) && drained !== false;
}

module.exports = {
    getStatus,
    setDirectorPinnedFast,
    setSessionPinnedFast,
    shutdown,
};
