// Obedience Test Game - NPC commands, sensor verification, reward/punish
// Devices: QIYA (pressure), QTZ (tiptoe/distance), DIANJI (shock), ZIDONGSUO (lock)

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    rounds: 5,                // Number of command rounds
    commandTimeout: 30,       // Seconds to comply per command
    holdDuration: 10,         // Seconds to hold position after complying
    shockIntensity: 40,       // Punishment intensity
    shockDuration: 2,         // Punishment duration
    vibeRewardIntensity: 80,  // Reward vibration intensity
    vibeRewardDuration: 5,    // Reward duration
    pressureThreshold: 15,    // kPa for posture check
    gracePeriod: 3,           // Seconds before checking compliance
};

const COMMANDS = [
    { id: 'kneel', name: '跪下', check: 'pressure', target: 20 },
    { id: 'tiptoe', name: '踮脚', check: 'tiptoe', target: true },
    { id: 'squeeze', name: '夹紧', check: 'pressure', target: 25 },
    { id: 'hold_breath', name: '屏息', check: 'pressure', target: 18 },
    { id: 'deep', name: '深入', check: 'distance', target: 30 },
    { id: 'relax', name: '放松', check: 'pressure', target: 5 },
];

const STATES = {
    IDLE: 'idle',
    COMMAND: 'command',       // NPC issues a command
    WAITING: 'waiting',       // Grace period before checking
    CHECKING: 'checking',     // Verifying compliance
    PUNISH: 'punish',         // Shock for failure
    REWARD: 'reward',         // Vibe for success
    ROUND_END: 'round_end',   // Between rounds
    COMPLETE: 'complete',     // All rounds done
    END: 'end',
};

function createObedienceGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let round = 0;
    let currentCommand = null;
    let commandStartTime = null;
    let successCount = 0;
    let failCount = 0;

    const transitions = [
        { from: STATES.IDLE, event: 'start', to: STATES.COMMAND },
        { from: STATES.COMMAND, event: 'command_given', to: STATES.WAITING },
        { from: STATES.WAITING, event: 'grace_done', to: STATES.CHECKING },
        { from: STATES.CHECKING, event: 'passed', to: STATES.REWARD },
        { from: STATES.CHECKING, event: 'failed', to: STATES.PUNISH },
        { from: STATES.REWARD, event: 'reward_done', to: STATES.ROUND_END },
        { from: STATES.PUNISH, event: 'punish_done', to: STATES.ROUND_END },
        { from: STATES.ROUND_END, event: 'next_round', to: STATES.COMMAND },
        { from: STATES.ROUND_END, event: 'all_done', to: STATES.COMPLETE },
        { from: STATES.COMPLETE, event: 'end', to: STATES.END },
    ];

    const sm = new StateMachine({
        initialState: STATES.IDLE,
        states: STATES,
        transitions,
    });

    function pickCommand() {
        const available = COMMANDS.filter(c => c.id !== (currentCommand?.id));
        return available[Math.floor(Math.random() * available.length)];
    }

    function checkCompliance(sensors, command) {
        if (!command) return false;
        switch (command.check) {
            case 'pressure':
                return command.target <= 10 
                    ? sensors.pressure <= command.target 
                    : sensors.pressure >= command.target;
            case 'tiptoe':
                return sensors.tiptoe === command.target;
            case 'distance':
                return sensors.distance <= command.target;
            default:
                return false;
        }
    }

    return {
        sm,
        cfg,
        update(sensors, dt) {
            const state = sm.getState();
            const now = Date.now();
            let result = { state, round, successCount, failCount, command: currentCommand };

            if (state === STATES.IDLE) {
                sm.transition('start', {});
                return result;
            }

            if (state === STATES.COMMAND) {
                currentCommand = pickCommand();
                commandStartTime = now;
                sm.transition('command_given', { command: currentCommand });
                result.command = currentCommand;
                return result;
            }

            if (state === STATES.WAITING) {
                const elapsed = (now - commandStartTime) / 1000;
                if (elapsed >= cfg.gracePeriod) {
                    sm.transition('grace_done', {});
                }
                return result;
            }

            if (state === STATES.CHECKING) {
                const elapsed = (now - commandStartTime) / 1000;
                if (elapsed > cfg.commandTimeout) {
                    // Timeout = fail
                    failCount++;
                    sm.transition('failed', { reason: 'timeout' });
                    result.punish = { intensity: cfg.shockIntensity, duration: cfg.shockDuration };
                    return result;
                }
                if (checkCompliance(sensors, currentCommand)) {
                    // Hold for holdDuration
                    sm.transition('passed', {});
                    successCount++;
                    result.reward = { intensity: cfg.vibeRewardIntensity, duration: cfg.vibeRewardDuration };
                    return result;
                }
                return result; // Still checking
            }

            if (state === STATES.REWARD || state === STATES.PUNISH) {
                const event = state === STATES.REWARD ? 'reward_done' : 'punish_done';
                round++;
                sm.transition(event, {});
                if (round >= cfg.rounds) {
                    sm.transition('all_done', {});
                    result.complete = true;
                } else {
                    sm.transition('next_round', {});
                }
                return result;
            }

            return result;
        },
        start() {
            round = 0;
            successCount = 0;
            failCount = 0;
            currentCommand = null;
        },
        getCurrentCommand() {
            return currentCommand;
        },
    };
}

module.exports = { createObedienceGame, COMMANDS, STATES, DEFAULT_CONFIG };
