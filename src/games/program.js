// Training Program Game - Multi-phase progressive difficulty program
// Escalates through phases: warmup → challenge → intense → extreme → cooldown

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    phases: [
        { name: '热身', duration: 60, vibeMin: 10, vibeMax: 40, shockEnabled: false, pressureCheck: false },
        { name: '挑战', duration: 90, vibeMin: 30, vibeMax: 100, shockEnabled: false, pressureCheck: true, pressureMin: 8 },
        { name: '强化', duration: 120, vibeMin: 60, vibeMax: 180, shockEnabled: true, shockIntensity: 25, pressureCheck: true, pressureMin: 12 },
        { name: '极限', duration: 90, vibeMin: 100, vibeMax: 255, shockEnabled: true, shockIntensity: 45, pressureCheck: true, pressureMin: 15, pressureMax: 28 },
        { name: '冷却', duration: 60, vibeMin: 20, vibeMax: 60, shockEnabled: false, pressureCheck: false },
    ],
    failStrikesPerPhase: 2,   // Strikes per phase before skipping to next
    shockDuration: 2,
    holdDuration: 3,           // Seconds to hold position after phase transition
};

const STATES = {
    IDLE: 'idle',
    PHASE_ACTIVE: 'phase_active',
    HOLD: 'hold',
    PUNISH: 'punish',
    PHASE_COMPLETE: 'phase_complete',
    ALL_COMPLETE: 'all_complete',
    FAILED: 'failed',
};

function createProgramGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let phaseIndex = 0;
    let phaseStartTime = null;
    let phaseStrikes = 0;
    let totalStrikes = 0;
    let currentVibe = 0;
    let phaseResults = [];

    const transitions = [
        { from: STATES.IDLE, event: 'start', to: STATES.PHASE_ACTIVE },
        { from: STATES.PHASE_ACTIVE, event: 'violation', to: STATES.PUNISH },
        { from: STATES.PHASE_ACTIVE, event: 'phase_done', to: STATES.HOLD },
        { from: STATES.HOLD, event: 'hold_done', to: STATES.PHASE_COMPLETE },
        { from: STATES.PUNISH, event: 'resume', to: STATES.PHASE_ACTIVE },
        { from: STATES.PHASE_COMPLETE, event: 'next', to: STATES.PHASE_ACTIVE },
        { from: STATES.PHASE_COMPLETE, event: 'done', to: STATES.ALL_COMPLETE },
        { from: STATES.PHASE_ACTIVE, event: 'phase_failed', to: STATES.PHASE_COMPLETE },
        { from: STATES.PUNISH, event: 'phase_failed', to: STATES.PHASE_COMPLETE },
    ];

    const sm = new StateMachine({
        initialState: STATES.IDLE,
        states: STATES,
        transitions,
    });

    function getCurrentPhase() {
        return cfg.phases[phaseIndex] || null;
    }

    function generateVibe(phase) {
        const range = phase.vibeMax - phase.vibeMin;
        // Gradually increase within phase
        const elapsed = phaseStartTime ? (Date.now() - phaseStartTime) / 1000 : 0;
        const progress = Math.min(1, elapsed / phase.duration);
        const base = phase.vibeMin + range * progress;
        // Add some randomness
        const jitter = range * 0.15 * (Math.random() * 2 - 1);
        return Math.round(Math.min(phase.vibeMax, Math.max(phase.vibeMin, base + jitter)));
    }

    return {
        sm,
        cfg,
        update(sensors, dt) {
            const state = sm.getState();
            const now = Date.now();
            const phase = getCurrentPhase();

            if (state === STATES.IDLE) {
                phaseIndex = 0;
                phaseStartTime = now;
                phaseStrikes = 0;
                totalStrikes = 0;
                phaseResults = [];
                sm.transition('start', {});
                return { state: STATES.PHASE_ACTIVE, phase: phase?.name, phaseIndex, totalPhases: cfg.phases.length };
            }

            if (!phase) {
                return { state: STATES.ALL_COMPLETE, complete: true, results: phaseResults };
            }

            const elapsed = (now - phaseStartTime) / 1000;
            const remaining = Math.max(0, phase.duration - elapsed);

            // Check pressure violations
            if (phase.pressureCheck && state === STATES.PHASE_ACTIVE) {
                if (phase.pressureMin && sensors.pressure < phase.pressureMin) {
                    phaseStrikes++;
                    totalStrikes++;
                    if (phaseStrikes >= cfg.failStrikesPerPhase) {
                        phaseResults.push({ phase: phase.name, passed: false, strikes: phaseStrikes });
                        sm.transition('phase_failed', {});
                        return { state: STATES.PHASE_COMPLETE, skipped: true, reason: '姿势不合格' };
                    }
                    sm.transition('violation', {});
                    return {
                        state: STATES.PUNISH,
                        phase: phase.name,
                        shock: { intensity: phase.shockIntensity || 30, duration: cfg.shockDuration },
                        strikes: phaseStrikes,
                        remaining,
                    };
                }
                if (phase.pressureMax && sensors.pressure > phase.pressureMax) {
                    phaseStrikes++;
                    totalStrikes++;
                    sm.transition('violation', {});
                    return {
                        state: STATES.PUNISH,
                        phase: phase.name,
                        shock: { intensity: (phase.shockIntensity || 30) + 10, duration: cfg.shockDuration },
                        reason: '超限',
                        strikes: phaseStrikes,
                        remaining,
                    };
                }
            }

            // Phase timeout
            if (remaining <= 0 && state === STATES.PHASE_ACTIVE) {
                phaseResults.push({ phase: phase.name, passed: true, strikes: phaseStrikes });
                sm.transition('phase_done', {});
                return { state: STATES.HOLD, phase: phase.name, holdRemaining: cfg.holdDuration };
            }

            // Generate vibration
            currentVibe = phase ? generateVibe(phase) : 0;

            if (state === STATES.PHASE_ACTIVE) {
                return {
                    state,
                    phase: phase.name,
                    phaseIndex,
                    totalPhases: cfg.phases.length,
                    vibe: currentVibe,
                    remaining,
                    strikes: phaseStrikes,
                };
            }

            if (state === STATES.PUNISH) {
                sm.transition('resume', {});
                return {
                    state: STATES.PHASE_ACTIVE,
                    phase: phase.name,
                    vibe: 0,
                    remaining,
                    strikes: phaseStrikes,
                };
            }

            if (state === STATES.HOLD) {
                sm.transition('hold_done', {});
                return { state: STATES.PHASE_COMPLETE, phase: phase.name };
            }

            if (state === STATES.PHASE_COMPLETE) {
                phaseIndex++;
                phaseStrikes = 0;
                if (phaseIndex >= cfg.phases.length) {
                    sm.transition('done', {});
                    return { state: STATES.ALL_COMPLETE, complete: true, results: phaseResults };
                }
                phaseStartTime = now;
                sm.transition('next', {});
                const nextPhase = cfg.phases[phaseIndex];
                return { state: STATES.PHASE_ACTIVE, phase: nextPhase.name, phaseIndex, totalPhases: cfg.phases.length };
            }

            return { state, phase: phase?.name, vibe: currentVibe };
        },
        start() {
            phaseIndex = 0;
            phaseStrikes = 0;
            totalStrikes = 0;
            phaseResults = [];
            phaseStartTime = null;
            currentVibe = 0;
        },
        getStats() {
            return { phaseIndex, totalStrikes, phaseResults, currentVibe };
        },
    };
}

module.exports = { createProgramGame, STATES, DEFAULT_CONFIG };
