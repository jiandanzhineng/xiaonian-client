// Timer Challenge Game - Complete sensor task before timeout or get punished
// Devices: QIYA (pressure), QTZ (tiptoe), DZC01 (weight), DIANJI (shock)

const { StateMachine } = require('../stateMachineEngine');

const DEFAULT_CONFIG = {
    timeLimit: 60,            // Seconds to complete
    taskType: 'pressure',     // 'pressure', 'weight_change', 'tiptoe_hold', 'combo'
    pressureTarget: 20,       // kPa target
    pressureTolerance: 3,     // +/- tolerance
    weightTarget: 300,        // Grams change
    shockIntensity: 50,       // Punishment
    shockDuration: 3,
    gracePeriod: 3,           // Seconds before checking
    comboCount: 3,            // Number of combo tasks
};

const TASKS = {
    pressure: { label: '保持气压', check: 'pressure', target: 20, hold: true },
    weight_change: { label: '重量变化', check: 'weight', target: 300 },
    tiptoe_hold: { label: '持续踮脚', check: 'tiptoe', target: true, hold: true },
    squeeze: { label: '夹紧', check: 'pressure', target: 25, hold: true },
    relax: { label: '放松', check: 'pressure', target: 5, hold: true },
    deep: { label: '深入', check: 'distance', target: 30 },
    shallow: { label: '浅出', check: 'distance', target: 100 },
};

const STATES = {
    IDLE: 'idle',
    TASK: 'task',           // Task announced
    GRACE: 'grace',         // Preparation time
    ACTIVE: 'active',       // Monitoring
    SUCCESS: 'success',     // Passed
    FAIL: 'fail',           // Timeout or violation
    PUNISH: 'punish',       // Shock for failure
    COMPLETE: 'complete',   // All tasks done
};

function createTimerGame(config = {}) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    let taskIndex = 0;
    let taskStartTime = null;
    let currentTask = null;
    let initialWeight = 0;
    let successCount = 0;
    let failCount = 0;

    function pickTask() {
        if (cfg.taskType === 'combo') {
            const keys = Object.keys(TASKS);
            return TASKS[keys[taskIndex % keys.length]];
        }
        return TASKS[cfg.taskType] || TASKS.pressure;
    }

    const transitions = [
        { from: STATES.IDLE, event: 'start', to: STATES.TASK },
        { from: STATES.TASK, event: 'ready', to: STATES.GRACE },
        { from: STATES.GRACE, event: 'go', to: STATES.ACTIVE },
        { from: STATES.ACTIVE, event: 'passed', to: STATES.SUCCESS },
        { from: STATES.ACTIVE, event: 'timeout', to: STATES.FAIL },
        { from: STATES.FAIL, event: 'punish', to: STATES.PUNISH },
        { from: STATES.PUNISH, event: 'next', to: STATES.TASK },
        { from: STATES.SUCCESS, event: 'next', to: STATES.TASK },
        { from: STATES.SUCCESS, event: 'done', to: STATES.COMPLETE },
        { from: STATES.FAIL, event: 'done', to: STATES.COMPLETE },
    ];

    const sm = new StateMachine({
        initialState: STATES.IDLE,
        states: STATES,
        transitions,
    });

    function checkTask(sensors) {
        if (!currentTask) return false;
        switch (currentTask.check) {
            case 'pressure':
                const t = currentTask.target;
                const tol = cfg.pressureTolerance;
                return sensors.pressure >= (t - tol) && sensors.pressure <= (t + tol);
            case 'tiptoe':
                return sensors.tiptoe === currentTask.target;
            case 'weight':
                return Math.abs(sensors.weight - initialWeight) >= currentTask.target;
            case 'distance':
                return sensors.distance <= currentTask.target;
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

            if (state === STATES.IDLE) {
                sm.transition('start', {});
                return { state };
            }

            if (state === STATES.TASK) {
                currentTask = pickTask();
                taskStartTime = now;
                initialWeight = sensors.weight || 0;
                sm.transition('ready', { task: currentTask });
                return { state: STATES.GRACE, task: currentTask, remaining: cfg.gracePeriod };
            }

            if (state === STATES.GRACE) {
                const elapsed = (now - taskStartTime) / 1000;
                if (elapsed >= cfg.gracePeriod) {
                    taskStartTime = now;
                    sm.transition('go', {});
                    return { state: STATES.ACTIVE, task: currentTask, remaining: cfg.timeLimit };
                }
                return { state, task: currentTask, remaining: Math.ceil(cfg.gracePeriod - elapsed) };
            }

            if (state === STATES.ACTIVE) {
                const elapsed = (now - taskStartTime) / 1000;
                const remaining = Math.max(0, cfg.timeLimit - elapsed);
                
                if (checkTask(sensors)) {
                    // Must hold for holdDuration in hold tasks
                    if (currentTask.hold && elapsed < 2) {
                        return { state, task: currentTask, remaining, holding: true };
                    }
                    successCount++;
                    taskIndex++;
                    const done = cfg.taskType === 'combo' && taskIndex >= cfg.comboCount;
                    sm.transition(done ? 'done' : 'next', {});
                    return { state: done ? STATES.COMPLETE : STATES.SUCCESS, success: true, successCount, failCount };
                }
                
                if (elapsed >= cfg.timeLimit) {
                    failCount++;
                    sm.transition('timeout', {});
                    return { state: STATES.FAIL, fail: true, shock: { intensity: cfg.shockIntensity, duration: cfg.shockDuration }, successCount, failCount };
                }
                
                return { state, task: currentTask, remaining, successCount, failCount };
            }

            if (state === STATES.FAIL) {
                sm.transition('punish', {});
                return { state: STATES.PUNISH, shock: { intensity: cfg.shockIntensity, duration: cfg.shockDuration } };
            }

            if (state === STATES.PUNISH) {
                taskIndex++;
                const done = cfg.taskType === 'combo' && taskIndex >= cfg.comboCount;
                sm.transition(done ? 'done' : 'next', {});
                return { state: done ? STATES.COMPLETE : STATES.TASK, successCount, failCount };
            }

            if (state === STATES.SUCCESS) {
                taskIndex++;
                const done = (cfg.taskType !== 'combo') || taskIndex >= cfg.comboCount;
                sm.transition(done ? 'done' : 'next', {});
                return { state: done ? STATES.COMPLETE : STATES.TASK, successCount, failCount };
            }

            return { state, successCount, failCount };
        },
        start() {
            taskIndex = 0;
            successCount = 0;
            failCount = 0;
            currentTask = null;
        },
    };
}

module.exports = { createTimerGame, TASKS, STATES, DEFAULT_CONFIG };
