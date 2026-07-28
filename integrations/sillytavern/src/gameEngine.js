// Game Engine Runner - polls sensors via gateway, drives state machines
const gatewayClient = require('./gatewayClient');
const cooldown = require('./cooldownManager');
const config = require('./config');
const { createEdgingGame } = require('./games/edging');
const { createHoldGame } = require('./games/hold');
const { createObedienceGame } = require('./games/obedience');
const { createEnduranceGame } = require('./games/endurance');
const { createRouletteGame } = require('./games/roulette');
const { createTimerGame } = require('./games/timer');
const { createTeaseGame } = require('./games/tease');
const { createProgramGame } = require('./games/program');
const deviceRegistry = require('./deviceRegistry');
const outputScheduler = require('./outputScheduler');
const { appendAuditLog } = require('./auditLog');
const { isSafetyConsentAccepted } = require('./safetyConsent');
const { createOutputPermit, isChannelEnabled, isOutputPermitCurrent } = require('./channelPermissions');
const { stopOutputTarget } = require('./channelControlService');
const { validateGameConfigPatch } = require('./gameConfigValidation');

const GAME_TYPES = {
    edging: createEdgingGame,
    hold: createHoldGame,
    obedience: createObedienceGame,
    endurance: createEnduranceGame,
    roulette: createRouletteGame,
    timer: createTimerGame,
    tease: createTeaseGame,
    program: createProgramGame,
};

const TICK_INTERVAL = config.gameTickMs;

class GameRunner {
    constructor() {
        this.activeGame = null;
        this.gameType = null;
        this.intervalId = null;
        this.listeners = [];
        this.lifecycleListeners = new Set();
        this.lastResult = null;
        this.consecutiveErrors = 0;
        this.maxConsecutiveErrors = 10;
        this.tickInFlight = false;
        this.generation = 0;
    }

    onStateChange(fn) {
        this.listeners.push(fn);
    }

    onLifecycleChange(fn) {
        if (typeof fn !== 'function') return () => {};
        this.lifecycleListeners.add(fn);
        return () => this.lifecycleListeners.delete(fn);
    }

    emitLifecycle(event) {
        for (const fn of this.lifecycleListeners) {
            try { fn(event); } catch {}
        }
    }

    start(type, gameConfig = {}) {
        if (!GAME_TYPES[type]) throw new Error(`Unknown game type: ${type}`);
        const validation = validateGameConfigPatch(type, gameConfig);
        if (!validation.ok) return validation;
        if (this.activeGame) this.stop();

        this.gameType = type;
        this.activeGame = GAME_TYPES[type](validation.config);
        this.activeGame.start();
        this.lastResult = null;
        this.consecutiveErrors = 0;
        this.generation += 1;

        this.intervalId = setInterval(() => this.tick(), TICK_INTERVAL);
        this.emitLifecycle({ running: true, type });
        return {
            ok: true,
            type,
            state: this.activeGame.sm.getState(),
            applied: validation.applied,
            ignored: validation.ignored,
        };
    }

    stop() {
        const wasRunning = Boolean(this.activeGame || this.intervalId);
        const stoppedType = this.gameType;
        this.generation += 1;
        if (this.intervalId) clearInterval(this.intervalId);
        if (this.activeGame && typeof this.activeGame.stop === 'function') {
            this.activeGame.stop();
        }
        this.activeGame = null;
        this.gameType = null;
        this.intervalId = null;
        if (wasRunning) this.emitLifecycle({ running: false, type: stoppedType });
    }

    async tick() {
        if (!this.activeGame || this.tickInFlight) return;
        this.tickInFlight = true;
        const generation = this.generation;

        try {
            // Poll sensors from gateway
            const devices = await gatewayClient.getDevices();
            if (!this.activeGame || generation !== this.generation) return;
            const sensors = this.extractSensors(devices);

            const dt = TICK_INTERVAL / 1000;
            const result = this.updateActiveGame(sensors, dt);
            this.lastResult = result;
            this.consecutiveErrors = 0;  // Reset on success

            // Execute device commands based on game state
            await this.executeCommands(result);
            if (!this.activeGame || generation !== this.generation) return;

            // Notify listeners
            for (const fn of this.listeners) {
                try { fn(result); } catch {}
            }
        } catch (err) {
            this.consecutiveErrors++;
            if (this.consecutiveErrors >= this.maxConsecutiveErrors) {
                console.error('[st-iot-bridge] Gateway unreachable for too long, pausing game');
                this.stop();
            }
            // Otherwise just skip this tick, game state preserved
        } finally {
            this.tickInFlight = false;
        }
    }

    updateActiveGame(sensors, dt) {
        if (this.gameType === 'edging') {
            return this.activeGame.update(sensors.pressure, dt);
        }
        if (this.gameType === 'roulette') {
            return this.activeGame.update(dt);
        }
        return this.activeGame.update(sensors, dt);
    }

    extractSensors(devices) {
        const sensors = { weight: 0, pressure: 0, tiptoe: false };
        if (!Array.isArray(devices)) return sensors;

        for (const d of devices) {
            const props = d.data || d.properties || d.state || {};
            if (d.type === 'DZC01' || props.weight !== undefined) sensors.weight = props.weight || 0;
            if (d.type === 'QIYA' || d.type === 'CUNZHI01' || props.pressure !== undefined) sensors.pressure = props.pressure || 0;
            if (d.type === 'QTZ' || props.button0 !== undefined) sensors.tiptoe = props.button0 > 0;
            if (d.type === 'CUNZHI01' || props.pressure1 !== undefined) sensors.tiptoe = Number(props.pressure1 || 0) > 0;
        }
        return sensors;
    }

    normalizeCommandResult(result = {}) {
        const command = { ...result };

        if (command.reward && typeof command.reward === 'object') {
            command.vibe = true;
            if (command.vibeIntensity === undefined) command.vibeIntensity = command.reward.intensity;
            if (command.vibeDuration === undefined) command.vibeDuration = command.reward.duration;
        }

        if (command.punish && typeof command.punish === 'object') {
            command.shock = true;
            if (command.shockIntensity === undefined) command.shockIntensity = command.punish.intensity;
            if (command.shockDuration === undefined) command.shockDuration = command.punish.duration;
        }

        if (command.vibe && typeof command.vibe === 'object') {
            if (command.vibeIntensity === undefined) command.vibeIntensity = command.vibe.intensity;
            if (command.vibeDuration === undefined) command.vibeDuration = command.vibe.duration;
            command.vibe = true;
        }

        if (command.shock && typeof command.shock === 'object') {
            if (command.shockIntensity === undefined) command.shockIntensity = command.shock.intensity;
            if (command.shockDuration === undefined) command.shockDuration = command.shock.duration;
            command.shock = true;
        }

        return command;
    }

    async executeCommands(result) {
        if (!result) return;
        const command = this.normalizeCommandResult(result);

        if (command.device === 'vibe') {
            command.vibe = true;
            command.vibeIntensity = command.intensity;
            command.vibeDuration = Math.max(1, Math.round((command.duration || 1000) / 1000));
        }
        if (command.device === 'shock') {
            command.shock = true;
            command.shockIntensity = command.intensity;
            command.shockDuration = Math.max(1, Math.round((command.duration || 1000) / 1000));
        }

        const hasActuatorOutput = Boolean(command.vibe || command.shock);
        if (hasActuatorOutput && (!config.enabled || !isSafetyConsentAccepted(config))) return;
        const devices = await gatewayClient.getDevices().catch(() => []);

        const findTargetFor = (capability) => {
            const device = deviceRegistry.findDeviceByCapability(devices, capability);
            if (!device) return null;
            return {
                deviceId: deviceRegistry.deviceIdOf(device),
                binding: deviceRegistry.getDirectCommandBinding({
                    deviceType: device.type,
                    requestedCapability: capability,
                    prefersVoltage: capability === 'shock',
                }),
            };
        };

        const dispatchMomentaryCommand = async (target, channel, value, durationSeconds) => {
            if (!target || !target.deviceId || !target.binding) return false;
            const durationMs = Math.max(0, Math.round(durationSeconds * 1000));
            const outputPermit = createOutputPermit(channel);

            if (target.binding.mode === 'capability') {
                try {
                    await gatewayClient.invokeCapabilityAction(
                        target.deviceId,
                        target.binding.capability,
                        target.binding.action,
                        { [target.binding.valueKey]: value },
                        { durationMs },
                    );
                } catch (err) {
                    appendAuditLog({
                        kind: 'game-output',
                        ok: false,
                        deviceId: target.deviceId,
                        channel,
                        value,
                        durationMs,
                        controlPath: `${target.binding.capability}.${target.binding.action}`,
                        source: 'game-engine',
                        error: err?.message || 'Gateway unreachable',
                    });
                    return false;
                }

                if (!isOutputPermitCurrent(outputPermit)) {
                    const stop = await stopOutputTarget({
                        deviceId: target.deviceId,
                        channel,
                    });
                    appendAuditLog({
                        kind: 'game-output',
                        ok: false,
                        deviceId: target.deviceId,
                        channel,
                        value,
                        durationMs,
                        source: 'game-engine',
                        error: 'Output permission changed while game command was in flight',
                        recovered: stop.ok,
                    });
                    return false;
                }

                if (target.binding.stopAction) {
                    outputScheduler.scheduleStop({
                        deviceId: target.deviceId,
                        channel: target.binding.capability,
                        durationMs,
                        stop: () => gatewayClient.stopDeviceOutput({
                            deviceId: target.deviceId,
                            capability: channel,
                            source: 'sillytavern-game-auto-stop',
                            note: '酒馆本地玩法到时并确认归零',
                        }),
                        audit: { source: 'game-engine', controlPath: `${target.binding.capability}.${target.binding.stopAction}` },
                    });
                }
                appendAuditLog({
                    kind: 'game-output',
                    ok: true,
                    deviceId: target.deviceId,
                    channel: target.binding.capability,
                    value,
                    durationMs,
                    controlPath: `${target.binding.capability}.${target.binding.action}`,
                    source: 'game-engine',
                });
                return true;
            }

            try {
                await gatewayClient.sendCommand(target.deviceId, target.binding.operation, {
                    [target.binding.valueKey]: value,
                }, { durationMs });
            } catch (err) {
                appendAuditLog({
                    kind: 'game-output',
                    ok: false,
                    deviceId: target.deviceId,
                    channel,
                    value,
                    durationMs,
                    controlPath: target.binding.operation,
                    source: 'game-engine',
                    error: err?.message || 'Gateway unreachable',
                });
                return false;
            }

            if (!isOutputPermitCurrent(outputPermit)) {
                const stop = await stopOutputTarget({
                    deviceId: target.deviceId,
                    channel,
                });
                appendAuditLog({
                    kind: 'game-output',
                    ok: false,
                    deviceId: target.deviceId,
                    channel,
                    value,
                    durationMs,
                    source: 'game-engine',
                    error: 'Output permission changed while game command was in flight',
                    recovered: stop.ok,
                });
                return false;
            }

            if (target.binding.stopOperation) {
                outputScheduler.scheduleStop({
                    deviceId: target.deviceId,
                    channel,
                    durationMs,
                    stop: () => gatewayClient.stopDeviceOutput({
                        deviceId: target.deviceId,
                        capability: channel,
                        source: 'sillytavern-game-auto-stop',
                        note: '酒馆本地玩法到时并确认归零',
                    }),
                    audit: { source: 'game-engine', controlPath: target.binding.stopOperation },
                });
            }
            appendAuditLog({
                kind: 'game-output',
                ok: true,
                deviceId: target.deviceId,
                channel,
                value,
                durationMs,
                controlPath: target.binding.operation,
                source: 'game-engine',
            });
            return true;
        };

        if (hasActuatorOutput && !cooldown.checkCooldown().allowed) return;
        let actuatorTriggered = false;

        // Vibration command
        if (command.vibe && isChannelEnabled('strength')) {
            const target = findTargetFor('vibe');
            if (target) {
                const baseValue = command.vibeIntensity !== undefined
                    ? command.vibeIntensity
                    : (typeof command.vibe === 'number' ? command.vibe : 0);
                const value = cooldown.clamp(Number(baseValue), 0, config.strengthMax);
                const durationSeconds = cooldown.clamp(Number(command.vibeDuration || 5), 1, Math.ceil(config.maxDurationMs / 1000));
                actuatorTriggered = await dispatchMomentaryCommand(target, 'strength', value, durationSeconds) || actuatorTriggered;
            }
        }

        // Shock command
        if (command.shock && isChannelEnabled('shock')) {
            const target = findTargetFor('shock');
            if (target) {
                const baseVoltage = command.shockIntensity !== undefined
                    ? command.shockIntensity
                    : (command.intensity !== undefined ? command.intensity : 24);
                const voltage = cooldown.clamp(Number(baseVoltage), 0, config.voltageMax);
                const durationSeconds = cooldown.clamp(Number(command.shockDuration || command.duration || 3), 1, Math.ceil(config.maxDurationMs / 1000));
                actuatorTriggered = await dispatchMomentaryCommand(target, 'shock', voltage, durationSeconds) || actuatorTriggered;
            }
        }

        if (actuatorTriggered) cooldown.recordTrigger();

        // Unlock command
        if (command.unlock) {
            const target = findTargetFor('lock');
            if (target?.deviceId) {
                const unlockOp = target.binding.stopOperation || 'unlock';
                await gatewayClient.sendCommand(target.deviceId, unlockOp).catch(() => {});
            }
        }
    }

    getState() {
        if (!this.activeGame) return { running: false };
        const base = {
            running: true,
            type: this.gameType,
            state: this.activeGame.sm.getState(),
        };
        // Merge game-specific stats if available
        if (this.activeGame.getStats) {
            Object.assign(base, this.activeGame.getStats());
        }
        // Include last sensor reading
        if (this.lastResult) {
            base.lastResult = this.lastResult;
        }
        return base;
    }

    adjust(gameConfig) {
        if (!this.activeGame) return { ok: false, error: 'No active game' };
        if (!gameConfig || typeof gameConfig !== 'object' || Array.isArray(gameConfig)) {
            return { ok: false, error: 'config object required' };
        }
        const validation = validateGameConfigPatch(this.gameType, gameConfig, this.activeGame.cfg);
        if (!validation.ok) return validation;
        if (typeof this.activeGame.adjust === 'function') {
            const sanitized = Object.fromEntries(validation.applied.map((key) => [key, validation.config[key]]));
            const result = this.activeGame.adjust(sanitized);
            return { ...validation, ...(result || {}) };
        }
        if (!this.activeGame.cfg) return { ok: false, error: 'Game does not support live config' };
        Object.assign(this.activeGame.cfg, validation.config);
        return { ...validation, config: this.activeGame.cfg };
    }

    triggerEvent(event, data = {}) {
        if (!this.activeGame) return { ok: false, error: 'No active game' };
        if (typeof this.activeGame.forceEvent === 'function') {
            const forced = this.activeGame.forceEvent(event, data);
            if (forced && forced.ok !== false) {
                this.lastResult = forced.command || forced.result || this.lastResult;
                return { ok: true, forced: true, event, result: forced };
            }
        }
        const sm = this.activeGame.sm;
        if (!sm) return { ok: false, error: 'No state machine' };
        const result = sm.transition(event, data);
        if (result.ok) return { ok: true, from: result.from, to: result.to, currentState: sm.getState() };
        const fallback = this.fallbackEventCommand(event, data);
        if (fallback) {
            this.lastResult = fallback;
            return { ok: true, forced: true, fallback: true, event, result: fallback, currentState: sm.getState() };
        }
        return { ok: false, error: 'Event not supported', event, currentState: sm.getState() };
    }

    fallbackEventCommand(event, data = {}) {
        if (event === 'punish' || event === 'violation') {
            return { shock: true, shockIntensity: data.intensity || 20, shockDuration: data.duration || 1 };
        }
        if (event === 'reward') {
            return { vibe: true, vibeIntensity: data.intensity || 20, vibeDuration: data.duration || 1 };
        }
        if (event === 'mercy') {
            return { vibe: 0, shock: false };
        }
        return null;
    }
}

module.exports = { GameRunner, GAME_TYPES };
