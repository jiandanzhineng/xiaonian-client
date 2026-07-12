// Air Pressure Edging Game - 3-stage state machine
// Devices: QIYA (pressure sensor), TD01 (vibration motor), DIANJI (shock, optional)

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    gameDurationMin: 20,       // Total game time in minutes
    criticalPressure: 20,      // kPa - trigger shock & edging
    middlePressure: 19.2,      // kPa - enter intelligent control
    shockIntensity: 20,        // Voltage for penalty shock
    shockDuration: 3,          // Seconds of shock
    lowPressureDelay: 5,       // Cooldown seconds after edging
    maxVibeStrength: 255,      // Max vibration (0-255)
    intensityRampRate: 2,      // Vibe increase per second in calm phase
    intensityJitter: 0,        // Random jitter percentage
    delayRampRate: 2,          // Vibe increase per second after delay
};

const STATES = {
    CALM: 'calm',           // 平静期 - vibration slowly ramps up
    MIDDLE: 'middle',       // 中期 - intelligent control (higher pressure → lower vibe)
    EDGING: 'edging',       // 边缘期 - shock triggered, vibration stops
    DELAY: 'delay',         // 延迟期 - cooldown after edging
    END: 'end',            // Game over
};

function createEdgingGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let vibeStrength = 0;
    let gameStartTime = null;
    let lastPressure = 0;

    const transitions = [
        // Calm → Middle: pressure exceeds middle threshold
        { from: STATES.CALM, event: 'pressure_high', to: STATES.MIDDLE,
            guard: (ctx) => ctx.pressure > cfg.middlePressure },
        // Middle → Edging: pressure hits critical
        { from: STATES.MIDDLE, event: 'pressure_critical', to: STATES.EDGING,
            guard: (ctx) => ctx.pressure >= cfg.criticalPressure },
        // Middle → Calm: pressure drops back below middle
        { from: STATES.MIDDLE, event: 'pressure_low', to: STATES.CALM,
            guard: (ctx) => ctx.pressure < cfg.middlePressure },
        // Edging → Delay: after shock, pressure drops
        { from: STATES.EDGING, event: 'pressure_normal', to: STATES.DELAY,
            guard: (ctx) => ctx.pressure < cfg.criticalPressure },
        // Delay → Middle or Calm
        { from: STATES.DELAY, event: 'delay_end', to: STATES.MIDDLE,
            guard: (ctx) => ctx.pressure >= cfg.middlePressure },
        { from: STATES.DELAY, event: 'delay_end', to: STATES.CALM,
            guard: (ctx) => ctx.pressure < cfg.middlePressure },
        // Any → End: time's up
        { from: STATES.CALM, event: 'time_up', to: STATES.END },
        { from: STATES.MIDDLE, event: 'time_up', to: STATES.END },
        { from: STATES.DELAY, event: 'time_up', to: STATES.END },
    ];

    const stateHandlers = {
        [STATES.CALM]: {
            enter: () => { vibeStrength = 0; },
            tick: (dt) => {
                vibeStrength = Math.min(vibeStrength + cfg.intensityRampRate * dt, cfg.maxVibeStrength);
                const jitter = vibeStrength * (cfg.intensityJitter / 100) * (Math.random() * 2 - 1);
                return { vibe: Math.round(vibeStrength + jitter), shock: false };
            },
        },
        [STATES.MIDDLE]: {
            tick: (dt, ctx) => {
                // Intelligent control: higher pressure → lower vibe (prevents premature climax)
                const pressureRatio = (ctx.pressure - cfg.middlePressure) / (cfg.criticalPressure - cfg.middlePressure);
                vibeStrength = Math.round(cfg.maxVibeStrength * (1 - pressureRatio));
                return { vibe: Math.max(0, vibeStrength), shock: false };
            },
        },
        [STATES.EDGING]: {
            enter: () => { vibeStrength = 0; },
            tick: () => {
                return { vibe: 0, shock: true, shockIntensity: cfg.shockIntensity, shockDuration: cfg.shockDuration };
            },
        },
        [STATES.DELAY]: {
            enter: () => { vibeStrength = 0; },
            tick: (dt) => {
                vibeStrength = Math.min(vibeStrength + cfg.delayRampRate * dt, cfg.maxVibeStrength * 0.3);
                return { vibe: Math.round(vibeStrength), shock: false };
            },
        },
        [STATES.END]: {
            tick: () => ({ vibe: 0, shock: false }),
        },
    };

    const sm = new StateMachine({
        initialState: STATES.CALM,
        states: STATES,
        transitions,
    });

    return {
        sm,
        cfg,
        stateHandlers,
        update(pressure, dt) {
            lastPressure = pressure;
            const elapsed = gameStartTime ? (Date.now() - gameStartTime) / 1000 : 0;
            
            // Check time limit
            if (gameStartTime && elapsed >= cfg.gameDurationMin * 60) {
                sm.transition('time_up', { pressure, elapsed });
            }
            // Check pressure thresholds
            else if (pressure >= cfg.criticalPressure && sm.getState() === STATES.MIDDLE) {
                sm.transition('pressure_critical', { pressure, elapsed });
            } else if (pressure >= cfg.middlePressure && sm.getState() === STATES.CALM) {
                sm.transition('pressure_high', { pressure, elapsed });
            } else if (pressure < cfg.middlePressure && sm.getState() === STATES.MIDDLE) {
                sm.transition('pressure_low', { pressure, elapsed });
            } else if (pressure < cfg.criticalPressure && sm.getState() === STATES.EDGING) {
                sm.transition('pressure_normal', { pressure, elapsed });
            }

            const handler = stateHandlers[sm.getState()] || stateHandlers[STATES.CALM];
            const commands = handler.tick ? handler.tick(dt, { pressure, elapsed }) : { vibe: 0, shock: false };
            
            return {
                state: sm.getState(),
                pressure,
                elapsed,
                ...commands,
            };
        },
        start() {
            gameStartTime = Date.now();
            sm.transition('start', {});
        },
        stop() {
            gameStartTime = null;
        },
    };
}

module.exports = { createEdgingGame, STATES: STATES, DEFAULT_CONFIG };
