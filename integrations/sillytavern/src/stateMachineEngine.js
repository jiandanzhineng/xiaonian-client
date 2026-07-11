// State machine engine for multi-device coordination
// Implements interaction patterns with sensor feedback loops

class StateMachine {
    constructor(config) {
        this.states = config.states || {};
        this.currentState = config.initialState || 'idle';
        this.transitions = config.transitions || [];
        this.onTransition = config.onTransition || (() => {});
    }

    transition(event, data = {}) {
        const match = this.transitions.find(
            t => t.from === this.currentState && t.event === event
        );
        if (match) {
            const prev = this.currentState;
            this.currentState = match.to;
            this.onTransition(prev, match.to, event, data);
            return { ok: true, from: prev, to: match.to };
        }
        return { ok: false, currentState: this.currentState };
    }

    getState() {
        return this.currentState;
    }
}

module.exports = { StateMachine };
