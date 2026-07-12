// Hold Challenge Game - Multi-device state machine
// Devices: DZC01 (weight scale), DIANJI (shock), TD01 (vibration), 
//           ZIDONGSUO (lock), QIYA (pressure sensor), QTZ (tiptoe sensor)

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    targetWeight: 500,         // Target weight change in grams
    changeThreshold: 10,       // Minimum change rate g/s
    stableWindow: 30,          // History window + cooldown seconds
    shockIntensity: 50,        // 0-100
    shockDuration: 3,          // Seconds
    pressureThreshold: 15,     // kPa - must maintain pressure above this
    tiptoeRequired: true,      // Must maintain tiptoe
    vibeStartProb: 0.3,       // Per-second probability of vibe starting
    vibeIntensity: 60,         // 0-100
    vibeDuration: 5,           // Seconds
    mode: 'drink',             // 'drink' (weight decreases) or 'hold' (weight increases)
};

const STATES = {
    LOCKED: 'locked',       // Waiting for game start
    RUNNING: 'running',     // Active monitoring
    PUNISH: 'punish',       // Executing shock
    COOLDOWN: 'cooldown',   // Post-punishment delay
    UNLOCKED: 'unlocked',   // Goal achieved
    END: 'end',            // Game over
};

function createHoldGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let weightHistory = [];
    let cumulativeChange = 0;
    let vibeTimer = null;
    let lastTickTime = Date.now();

    const transitions = [
        { from: STATES.LOCKED, event: 'start', to: STATES.RUNNING },
        { from: STATES.RUNNING, event: 'violation', to: STATES.PUNISH },
        { from: STATES.PUNISH, event: 'shock_done', to: STATES.COOLDOWN },
        { from: STATES.COOLDOWN, event: 'cooldown_end', to: STATES.RUNNING },
        { from: STATES.RUNNING, event: 'goal_reached', to: STATES.UNLOCKED },
        { from: STATES.UNLOCKED, event: 'end', to: STATES.END },
    ];

    const sm = new StateMachine({
        initialState: STATES.LOCKED,
        states: STATES,
        transitions,
    });

    function checkViolation(weight, pressure, tiptoe) {
        // Posture check
        if (pressure < cfg.pressureThreshold) {
            return { violated: true, reason: 'pressure_low' };
        }
        if (cfg.tiptoeRequired && !tiptoe) {
            return { violated: true, reason: 'tiptoe_fail' };
        }

        // Weight check
        weightHistory.push({ weight, time: Date.now() });
        // Trim old entries
        const cutoff = Date.now() - cfg.stableWindow * 1000;
        weightHistory = weightHistory.filter(w => w.time > cutoff);

        if (weightHistory.length < 2) return { violated: false };

        const recentWeights = weightHistory.map(w => w.weight);
        if (cfg.mode === 'drink') {
            // Weight should keep decreasing (drinking water)
            const minRecent = Math.min(...recentWeights);
            if (weight >= minRecent) {
                return { violated: true, reason: 'weight_not_improving' };
            }
        } else {
            // Weight should keep increasing (holding)
            const maxRecent = Math.max(...recentWeights);
            if (weight <= maxRecent) {
                return { violated: true, reason: 'weight_not_improving' };
            }
        }

        cumulativeChange += Math.abs(weight - recentWeights[recentWeights.length - 2]);
        return { violated: false };
    }

    function shouldVibe() {
        return Math.random() < cfg.vibeStartProb;
    }

    return {
        sm,
        cfg,
        update(sensors, dt) {
            const { weight, pressure, tiptoe } = sensors;
            const state = sm.getState();

            if (state === STATES.RUNNING) {
                const violation = checkViolation(weight, pressure, tiptoe);
                if (violation.violated) {
                    sm.transition('violation', { weight, pressure, tiptoe, reason: violation.reason });
                    return { state: STATES.PUNISH, shock: true, intensity: cfg.shockIntensity, duration: cfg.shockDuration };
                }

                // Random vibe
                const vibe = shouldVibe();
                if (vibe) {
                    return { state, vibe: true, vibeIntensity: cfg.vibeIntensity, vibeDuration: cfg.vibeDuration };
                }

                // Check goal
                if (cumulativeChange >= cfg.targetWeight) {
                    sm.transition('goal_reached', { weight, cumulativeChange });
                    return { state: STATES.UNLOCKED, unlock: true };
                }
            }

            if (state === STATES.PUNISH) {
                sm.transition('shock_done', {});
                return { state: STATES.COOLDOWN, waitMs: cfg.stableWindow * 1000 };
            }

            return { state, weight, pressure, tiptoe, cumulativeChange };
        },
        start() {
            weightHistory = [];
            cumulativeChange = 0;
            sm.transition('start', {});
        },
        stop() {
            sm.transition('end', {});
        },
    };
}

module.exports = { createHoldGame, STATES: STATES, DEFAULT_CONFIG };
