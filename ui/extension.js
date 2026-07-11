// SillyTavern UI Extension - IoT Bridge
// Registers function tools for AI characters + settings panel

import { registerFunctionTool, registerSlashCommand, getContext } from '../../../../script.js';

const PLUGIN_URL = '/api/plugins/st-iot-bridge';

// Register trigger function tool
registerFunctionTool({
    name: 'trigger_device',
    displayName: 'Trigger Device',
    description: 'Activate a connected hardware module. Use when the scene calls for haptic feedback or physical interaction. intensity=0-100, durationMs=200-5000.',
    parameters: {
        type: 'object',
        properties: {
            deviceType: {
                type: 'string',
                enum: ['pwm-output', 'dc-motor', 'servo'],
                description: 'Type of hardware module to activate',
            },
            intensity: {
                type: 'number',
                description: 'Output level 0-100',
            },
            durationMs: {
                type: 'number',
                description: 'Duration in milliseconds',
            },
        },
        required: ['deviceType', 'intensity', 'durationMs'],
    },
    action: async ({ deviceType, intensity, durationMs }) => {
        const resp = await fetch(`${PLUGIN_URL}/command`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceType, value: intensity, durationMs }),
        });
        const data = await resp.json();
        return JSON.stringify(data);
    },
    formatMessage: ({ deviceType, intensity, durationMs }) =>
        `Activating ${deviceType} at ${intensity}% for ${durationMs}ms...`,
});

// Register stop tool
registerFunctionTool({
    name: 'stop_device',
    displayName: 'Stop Device',
    description: 'Immediately stop all active hardware modules.',
    parameters: { type: 'object', properties: {} },
    action: async () => {
        const resp = await fetch(`${PLUGIN_URL}/stop`, { method: 'POST' });
        return JSON.stringify(await resp.json());
    },
    formatMessage: () => 'Stopping all devices...',
});

// Slash command for emergency stop
registerSlashCommand('stop-all', async () => {
    await fetch(`${PLUGIN_URL}/stop`, { method: 'POST' });
    return 'All devices stopped.';
});

// Game tools
registerFunctionTool({
    name: 'start_game',
    displayName: 'Start Game',
    description: 'Start an interactive challenge game with the connected hardware. Types: edging (pressure-based with haptic feedback), hold (endurance challenge with weight/pressure sensors).',
    parameters: {
        type: 'object',
        properties: {
            type: { type: 'string', enum: ['edging', 'hold', 'obedience', 'endurance', 'roulette', 'timer', 'tease', 'program'], description: 'Game type' },
            duration: { type: 'number', description: 'Game duration in minutes (edging only)' },
            targetWeight: { type: 'number', description: 'Target weight change in grams (hold only)' },
            intensity: { type: 'number', description: 'Challenge intensity 0-100' },
        },
        required: ['type'],
    },
    action: async (params) => {
        const config = {};
        if (params.duration) config.gameDurationMin = params.duration;
        if (params.targetWeight) config.targetWeight = params.targetWeight;
        if (params.intensity) {
            config.shockIntensity = params.intensity;
            config.maxVibeStrength = Math.round(params.intensity * 2.55);
        }
        const resp = await fetch(`${PLUGIN_URL}/game/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: params.type, config }),
        });
        return JSON.stringify(await resp.json());
    },
    formatMessage: ({ type }) => `Starting ${type} game...`,
});

registerFunctionTool({
    name: 'stop_game',
    displayName: 'Stop Game',
    description: 'Stop the currently running game and release all devices.',
    parameters: { type: 'object', properties: {} },
    action: async () => {
        const resp = await fetch(`${PLUGIN_URL}/game/stop`, { method: 'POST' });
        return JSON.stringify(await resp.json());
    },
    formatMessage: () => 'Game stopped.',
});

registerFunctionTool({
    name: 'check_game_state',
    displayName: 'Check Game State',
    description: 'Query the current state of the active game, including sensor readings, player stats, and phase progress. Use this to inform scene decisions and narrative — e.g. "they are struggling in the warning zone, apply more pressure in dialogue" or "they passed the obedience round, praise them".',
    parameters: { type: 'object', properties: {} },
    action: async () => {
        const resp = await fetch(`${PLUGIN_URL}/game/state`);
        return JSON.stringify(await resp.json());
    },
    formatMessage: () => 'Checking game state...',
});

// NPC干预: 实时调参
registerFunctionTool({
    name: 'adjust_game',
    displayName: 'Adjust Game',
    description: 'Modify the running game parameters in real-time. Use to escalate intensity, grant mercy, or change rules mid-game. Example: increase shockIntensity when player fails, reduce vibeMax as reward.',
    parameters: {
        type: 'object',
        properties: {
            intensity: { type: 'number', description: 'New intensity level (varies by game type)' },
            shockIntensity: { type: 'number', description: 'Override shock/punishment intensity' },
            timeLimit: { type: 'number', description: 'Change remaining time in seconds' },
            strikes: { type: 'number', description: 'Set strike count (0 = forgive all)' },
            pressureLimit: { type: 'number', description: 'Change pressure threshold' },
        },
    },
    action: async (params) => {
        const config = {};
        if (params.intensity !== undefined) {
            config.maxVibeStrength = Math.round(params.intensity * 2.55);
            config.shockIntensity = params.intensity;
        }
        if (params.shockIntensity !== undefined) config.shockIntensity = params.shockIntensity;
        if (params.timeLimit !== undefined) config.timeLimit = params.timeLimit;
        if (params.pressureLimit !== undefined) config.pressureLimit = params.pressureLimit;
        const resp = await fetch(`${PLUGIN_URL}/game/adjust`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config }),
        });
        return JSON.stringify(await resp.json());
    },
    formatMessage: () => 'Adjusting game parameters...',
});

// NPC干预: 手动触发事件
registerFunctionTool({
    name: 'trigger_game_event',
    displayName: 'Trigger Game Event',
    description: 'Force a game event immediately. Use for dramatic moments: trigger a punishment round when player talks back, grant a reward phase for good behavior, skip to the next challenge. Common events: punish, reward, next_round, phase_done, violation.',
    parameters: {
        type: 'object',
        properties: {
            event: { type: 'string', description: 'Event name: punish, reward, violation, next_round, skip_phase, mercy' },
            reason: { type: 'string', description: 'Why this event is triggered (narrative context)' },
        },
        required: ['event'],
    },
    action: async ({ event, reason }) => {
        const resp = await fetch(`${PLUGIN_URL}/game/trigger`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event, data: { reason, npcTriggered: true } }),
        });
        return JSON.stringify(await resp.json());
    },
    formatMessage: ({ event, reason }) => `Triggering game event: ${event}${reason ? ' — ' + reason : ''}`,
});
