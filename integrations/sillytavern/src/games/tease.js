// Tease & Denial Game - Random vibration bursts, must stay below pressure threshold
// Devices: TD01 (vibration), QIYA (pressure sensor), DIANJI (shock for failure)

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    duration: 300,            // Total game seconds
    pressureLimit: 18,        // kPa - must stay BELOW this
    vibeMin: 40,              // Min vibration intensity
    vibeMax: 200,             // Max vibration
    burstMin: 2,              // Min burst seconds
    burstMax: 8,              // Max burst seconds
    pauseMin: 3,              // Min pause between bursts
    pauseMax: 12,             // Max pause
    shockIntensity: 40,       // Punishment for going over
    shockDuration: 2,
    strikes: 3,               // Strikes before forced end
    edgeZone: 16,             // "Close" zone - extra teasing
};

const STATES = {
    IDLE: 'idle',
    BURST: 'burst',          // Vibration active
    PAUSE: 'pause',          // Rest period
    WARNING: 'warning',      // Close to limit
    PUNISH: 'punish',        // Went over limit
    EDGED: 'edged',          // Player stopped just in time
    COMPLETE: 'complete',
    FORCED_END: 'forced_end',
};

function createTeaseGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let strikes = 0;
    let gameStartTime = null;
    let burstEndTime = 0;
    let pauseEndTime = 0;
    let currentVibe = 0;
    let edgeCount = 0;
    let burstCount = 0;
    let nearMisses = 0;

    const transitions = [
        { from: STATES.IDLE, event: 'start', to: STATES.PAUSE },
        { from: STATES.PAUSE, event: 'burst', to: STATES.BURST },
        { from: STATES.BURST, event: 'pause', to: STATES.PAUSE },
        { from: STATES.BURST, event: 'warning', to: STATES.WARNING },
        { from: STATES.WARNING, event: 'safe', to: STATES.BURST },
        { from: STATES.WARNING, event: 'edged', to: STATES.EDGED },
        { from: STATES.BURST, event: 'violation', to: STATES.PUNISH },
        { from: STATES.WARNING, event: 'violation', to: STATES.PUNISH },
        { from: STATES.PUNISH, event: 'recover', to: STATES.PAUSE },
        { from: STATES.EDGED, event: 'recover', to: STATES.PAUSE },
        { from: STATES.PAUSE, event: 'time_up', to: STATES.COMPLETE },
        { from: STATES.BURST, event: 'time_up', to: STATES.COMPLETE },
        { from: STATES.PUNISH, event: 'too_many', to: STATES.FORCED_END },
    ];

    const sm = new StateMachine({
        initialState: STATES.IDLE,
        states: STATES,
        transitions,
    });

    function randomRange(min, max) {
        return min + Math.random() * (max - min);
    }

    function generateBurst() {
        currentVibe = Math.round(randomRange(cfg.vibeMin, cfg.vibeMax));
        const burstDuration = randomRange(cfg.burstMin, cfg.burstMax);
        burstEndTime = Date.now() + burstDuration * 1000;
        burstCount++;
        return { intensity: currentVibe, duration: burstDuration };
    }

    function generatePause() {
        const pauseDuration = randomRange(cfg.pauseMin, cfg.pauseMax);
        pauseEndTime = Date.now() + pauseDuration * 1000;
        return { duration: pauseDuration };
    }

    return {
        sm,
        cfg,
        update(sensors, dt) {
            const state = sm.getState();
            const now = Date.now();
            const elapsed = gameStartTime ? (now - gameStartTime) / 1000 : 0;
            const remaining = Math.max(0, cfg.duration - elapsed);

            if (state === STATES.IDLE) {
                sm.transition('start', {});
                gameStartTime = now;
                const pause = generatePause();
                return { state: STATES.PAUSE, vibe: 0, remaining, pauseRemaining: pause.duration };
            }

            // Time check
            if (remaining <= 0 && state !== STATES.COMPLETE && state !== STATES.FORCED_END) {
                sm.transition('time_up', {});
                return { state: STATES.COMPLETE, vibe: 0, remaining: 0, complete: true, edgeCount, burstCount, strikes };
            }

            // Check pressure violation
            if (sensors.pressure > cfg.pressureLimit && 
                (state === STATES.BURST || state === STATES.WARNING)) {
                strikes++;
                if (strikes >= cfg.strikes) {
                    sm.transition('too_many', {});
                    return { state: STATES.FORCED_END, vibe: 0, strikes, forced: true };
                }
                sm.transition('violation', {});
                return { 
                    state: STATES.PUNISH, 
                    vibe: 0, 
                    shock: { intensity: cfg.shockIntensity, duration: cfg.shockDuration },
                    strikes,
                    remaining,
                    reason: 'Pressure exceeded limit'
                };
            }

            // Check near-miss (close to edge)
            if (sensors.pressure >= cfg.edgeZone && sensors.pressure <= cfg.pressureLimit &&
                state === STATES.BURST) {
                nearMisses++;
                sm.transition('warning', {});
                return { state: STATES.WARNING, vibe: currentVibe, remaining, edgeZone: true };
            }

            if (state === STATES.WARNING && sensors.pressure < cfg.edgeZone) {
                sm.transition('safe', {});
                return { state: STATES.BURST, vibe: currentVibe, remaining };
            }

            // State machine ticks
            if (state === STATES.PAUSE) {
                if (now >= pauseEndTime) {
                    const burst = generateBurst();
                    sm.transition('burst', {});
                    return { state: STATES.BURST, vibe: burst.intensity, burstRemaining: burst.duration, remaining };
                }
                const pr = Math.ceil((pauseEndTime - now) / 1000);
                return { state, vibe: 0, remaining, pauseRemaining: pr };
            }

            if (state === STATES.BURST) {
                if (now >= burstEndTime) {
                    const pause = generatePause();
                    sm.transition('pause', {});
                    return { state: STATES.PAUSE, vibe: 0, remaining, pauseRemaining: pause.duration };
                }
                const br = Math.ceil((burstEndTime - now) / 1000);
                return { state, vibe: currentVibe, remaining, burstRemaining: br };
            }

            if (state === STATES.PUNISH || state === STATES.EDGED) {
                const event = state === STATES.EDGED ? 'recover' : 'recover';
                sm.transition(event, {});
                const pause = generatePause();
                currentVibe = Math.max(cfg.vibeMin, currentVibe * 0.8);
                return { state: STATES.PAUSE, vibe: 0, remaining, pauseRemaining: pause.duration };
            }

            return { state, vibe: 0, remaining, strikes, edgeCount, burstCount };
        },
        start() {
            strikes = 0;
            edgeCount = 0;
            burstCount = 0;
            nearMisses = 0;
            gameStartTime = null;
            currentVibe = 0;
        },
        getStats() {
            return { strikes, edgeCount, burstCount, nearMisses, currentVibe };
        },
    };
}

module.exports = { createTeaseGame, STATES, DEFAULT_CONFIG };
