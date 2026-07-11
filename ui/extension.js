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
