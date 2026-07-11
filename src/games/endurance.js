// Endurance Training Game - Vibration ramp, hold position, shock at failure
// Devices: TD01 (vibration), QIYA (pressure), DIANJI (shock)

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    startIntensity: 20,       // Starting vibration intensity
    maxIntensity: 255,        // Max vibration
    rampRate: 3,              // Intensity increase per second
    pressureMin: 10,          // Must maintain pressure above this
    pressureMax: 30,          // Must stay below this (can't climax)
    shockIntensity: 35,       // Penalty shock
    shockDuration: 2,         // Shock seconds
    failStrikes: 3,           // Strikes before game over
    holdBonusTime: 5,         // Extra seconds for perfect hold
};

const STATES = {
    IDLE: 'idle',
    RAMP: 'ramp',            // Vibration climbing
    WARNING: 'warning',       // Close to limits
    PUNISH: 'punish',        // Failed posture - shock
    RECOVER: 'recover',      // Post-punishment recovery
    CLIMAXED: 'climaxed',    // Player lost control (pressure too high)
    VICTORY: 'victory',      // Survived full duration
    END: 'end',
};

function createEnduranceGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let intensity = cfg.startIntensity;
    let strikes = 0;
    let survivalTime = 0;
    let gameStartTime = null;

    const transitions = [
        { from: STATES.IDLE, event: 'start', to: STATES.RAMP },
        { from: STATES.RAMP, event: 'warning_zone', to: STATES.WARNING },
        { from: STATES.WARNING, event: 'back_to_safe', to: STATES.RAMP },
        { from: STATES.RAMP, event: 'violation', to: STATES.PUNISH },
        { from: STATES.WARNING, event: 'violation', to: STATES.PUNISH },
        { from: STATES.PUNISH, event: 'recover', to: STATES.RECOVER },
        { from: STATES.RECOVER, event: 'resume', to: STATES.RAMP },
        { from: STATES.RAMP, event: 'climaxed', to: STATES.CLIMAXED },
        { from: STATES.WARNING, event: 'climaxed', to: STATES.CLIMAXED },
        { from: STATES.RAMP, event: 'victory', to: STATES.VICTORY },
        { from: STATES.WARNING, event: 'victory', to: STATES.VICTORY },
        { from: STATES.CLIMAXED, event: 'end', to: STATES.END },
        { from: STATES.VICTORY, event: 'end', to: STATES.END },
    ];

    const sm = new StateMachine({
        initialState: STATES.IDLE,
        states: STATES,
        transitions,
    });

    const warningZone = cfg.maxIntensity * 0.75;

    return {
        sm,
        cfg,
        update(sensors, dt) {
            const state = sm.getState();
            const now = Date.now();
            const elapsed = gameStartTime ? (now - gameStartTime) / 1000 : 0;
            survivalTime = Math.max(survivalTime, elapsed);

            if (state === STATES.IDLE) {
                intensity = cfg.startIntensity;
                sm.transition('start', {});
                gameStartTime = now;
                return { state, intensity, strikes, survivalTime, vibe: true };
            }

            // Check for climax (pressure too high)
            if (sensors.pressure > cfg.pressureMax) {
                sm.transition('climaxed', {});
                return { state: STATES.CLIMAXED, intensity: 0, strikes, survivalTime, climaxed: true };
            }

            // Check for posture violation (pressure too low)
            if (sensors.pressure < cfg.pressureMin) {
                strikes++;
                sm.transition('violation', {});
                intensity = Math.max(cfg.startIntensity, intensity * 0.7); // Reduce intensity
                return {
                    state: STATES.PUNISH,
                    intensity: 0,
                    strikes,
                    survivalTime,
                    shock: { intensity: cfg.shockIntensity, duration: cfg.shockDuration },
                };
            }

            // Ramp up intensity
            if (state === STATES.RAMP || state === STATES.RECOVER) {
                intensity = Math.min(intensity + cfg.rampRate * dt, cfg.maxIntensity);
                if (intensity >= warningZone && state !== STATES.WARNING) {
                    sm.transition('warning_zone', {});
                }
                return {
                    state: intensity >= warningZone ? STATES.WARNING : STATES.RAMP,
                    intensity: Math.round(intensity),
                    strikes,
                    survivalTime,
                    vibe: true,
                };
            }

            if (state === STATES.WARNING) {
                if (intensity < warningZone) {
                    sm.transition('back_to_safe', {});
                }
                return { state, intensity: Math.round(intensity), strikes, survivalTime, vibe: true };
            }

            if (state === STATES.PUNISH) {
                sm.transition('recover', {});
                return { state: STATES.RECOVER, intensity: 0, strikes, survivalTime };
            }

            if (state === STATES.RECOVER) {
                sm.transition('resume', {});
                return { state: STATES.RAMP, intensity: Math.round(intensity), strikes, survivalTime, vibe: true };
            }

            if (state === STATES.CLIMAXED) {
                intensity = 0;
                return { state, intensity: 0, strikes, survivalTime, climaxed: true };
            }

            if (state === STATES.VICTORY) {
                intensity = 0;
                return { state, intensity: 0, strikes, survivalTime, victory: true };
            }

            return { state, intensity: Math.round(intensity), strikes, survivalTime };
        },
        start() {
            intensity = cfg.startIntensity;
            strikes = 0;
            survivalTime = 0;
            gameStartTime = null;
        },
        getStats() {
            return {
                intensity: Math.round(intensity),
                strikes,
                survivalTime,
                maxIntensity: cfg.maxIntensity,
                state: sm.getState(),
            };
        },
        triggerVictory() {
            sm.transition('victory', {});
            intensity = 0;
        },
    };
}

module.exports = { createEnduranceGame, STATES, DEFAULT_CONFIG };
