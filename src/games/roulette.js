// Roulette Game - Random device activation with escalating intensity
// All devices eligible, AI or user "spins" to get random punishment/reward

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    rounds: 10,               // Number of spins
    minIntensity: 20,         // Starting intensity
    maxIntensity: 100,        // Max intensity
    intensityStep: 8,         // Increase per round
    minDuration: 1000,        // Min ms per activation
    maxDuration: 5000,        // Max ms
    cooldownBetween: 3000,    // Ms between spins
};

const DEVICE_POOL = [
    { type: 'vibe', label: '震动', intensityRange: [30, 255], paramKey: 'value' },
    { type: 'shock', label: '电脉冲', intensityRange: [10, 60], paramKey: 'voltage' },
    { type: 'vibe', label: '双重震动', intensityRange: [50, 200], paramKey: 'value', double: true },
    { type: 'shock', label: '强电脉冲', intensityRange: [30, 80], paramKey: 'voltage' },
    { type: 'vibe', label: '快速脉冲', intensityRange: [20, 150], paramKey: 'value', pulse: true },
    { type: 'shock', label: '持续电击', intensityRange: [15, 50], paramKey: 'voltage', sustained: true },
];

const STATES = {
    IDLE: 'idle',
    SPINNING: 'spinning',
    ACTIVE: 'active',
    COOLDOWN: 'cooldown',
    COMPLETE: 'complete',
};

function createRouletteGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let round = 0;
    let currentIntensity = cfg.minIntensity;
    let history = [];
    let cooldownUntil = 0;

    const transitions = [
        { from: STATES.IDLE, event: 'start', to: STATES.SPINNING },
        { from: STATES.SPINNING, event: 'result', to: STATES.ACTIVE },
        { from: STATES.ACTIVE, event: 'done', to: STATES.COOLDOWN },
        { from: STATES.COOLDOWN, event: 'next', to: STATES.SPINNING },
        { from: STATES.COOLDOWN, event: 'end', to: STATES.COMPLETE },
    ];

    const sm = new StateMachine({
        initialState: STATES.IDLE,
        states: STATES,
        transitions,
    });

    function spin() {
        currentIntensity = Math.min(currentIntensity + cfg.intensityStep, cfg.maxIntensity);
        const device = DEVICE_POOL[Math.floor(Math.random() * DEVICE_POOL.length)];
        const [minI, maxI] = device.intensityRange;
        const scaledIntensity = Math.round(minI + (currentIntensity / 100) * (maxI - minI));
        const duration = Math.round(cfg.minDuration + Math.random() * (cfg.maxDuration - cfg.minDuration));

        return {
            device: device.type,
            label: device.label,
            intensity: scaledIntensity,
            duration,
            double: device.double || false,
            pulse: device.pulse || false,
            sustained: device.sustained || false,
        };
    }

    return {
        sm,
        cfg,
        update(dt) {
            const state = sm.getState();
            const now = Date.now();

            if (state === STATES.IDLE) {
                sm.transition('start', {});
                return { state, round: 0, history };
            }

            if (state === STATES.SPINNING) {
                const result = spin();
                history.push({ ...result, round: round + 1 });
                sm.transition('result', { result });
                return { state: STATES.ACTIVE, ...result, round: round + 1, history };
            }

            if (state === STATES.ACTIVE) {
                sm.transition('done', {});
                return { state: STATES.COOLDOWN, cooldownMs: cfg.cooldownBetween };
            }

            if (state === STATES.COOLDOWN) {
                round++;
                if (round >= cfg.rounds) {
                    sm.transition('end', {});
                    return { state: STATES.COMPLETE, complete: true, history };
                }
                sm.transition('next', {});
                return { state: STATES.SPINNING };
            }

            return { state, round, history };
        },
        start() {
            round = 0;
            currentIntensity = cfg.minIntensity;
            history = [];
        },
    };
}

module.exports = { createRouletteGame, STATES, DEFAULT_CONFIG, DEVICE_POOL };
