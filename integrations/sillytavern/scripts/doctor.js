#!/usr/bin/env node
const { runDoctor } = require('../src/doctor');

runDoctor().then((result) => {
    for (const check of result.checks) {
        console.log(`${check.ok ? '✓' : '✗'} ${check.name}${check.details ? ` — ${check.details}` : ''}`);
    }
    process.exit(result.ok ? 0 : 1);
}).catch((err) => {
    console.error(err && err.message ? err.message : err);
    process.exit(1);
});
