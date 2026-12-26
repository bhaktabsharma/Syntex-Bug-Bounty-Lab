'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');

const BACKEND_DIR = path.resolve(__dirname, '..');

function runServer(envOverrides = {}, timeoutMs = 2500) {
    return new Promise((resolve) => {
        const env = { ...process.env, ...envOverrides };
        delete env.SYNTEX_IN_CONTAINER;
        if (!('SYNTEX_ALLOW_HOST_RUN' in envOverrides)) {
            delete env.SYNTEX_ALLOW_HOST_RUN;
        }
        const child = spawn(process.execPath, ['server.js'], {
            cwd: BACKEND_DIR,
            env,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d) => { stdout += d.toString(); });
        child.stderr.on('data', (d) => { stderr += d.toString(); });

        const timer = setTimeout(() => {
            child.kill('SIGTERM');
            resolve({ code: null, timedOut: true, stdout, stderr });
        }, timeoutMs);

        child.on('exit', (code) => {
            clearTimeout(timer);
            resolve({ code, timedOut: false, stdout, stderr });
        });
    });
}

test('containment: plain host start is blocked without SYNTEX_ALLOW_HOST_RUN=1', async () => {
    const res = await runServer({ PORT: '3991', WS_ENABLED: 'false' }, 1500);
    assert.notEqual(res.code, 0, `Expected non-zero exit when running on host without opt-in, got code=${res.code}, timedOut=${res.timedOut}`);
    assert.match(res.stderr + res.stdout, /SYNTEX_ALLOW_HOST_RUN=1/i);
});

test('containment: host opt-in binds 127.0.0.1 by default, not 0.0.0.0', async () => {
    const res = await runServer({
        PORT: '3992',
        WS_ENABLED: 'false',
        SYNTEX_ALLOW_HOST_RUN: '1',
    }, 1500);
    const output = res.stdout + res.stderr;
    assert.match(output, /127\.0\.0\.1:3992/);
    assert.doesNotMatch(output, /0\.0\.0\.0:3992/);
});
