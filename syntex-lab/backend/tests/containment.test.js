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

const {
    hostAllowlistMiddleware,
    requireSameSiteForRce,
} = require('../middleware/containment');
const corsMiddleware = require('../middleware/cors');

function mockReqRes(opts = {}) {
    const headers = {};
    const req = {
        path: opts.path || '/',
        method: opts.method || 'GET',
        headers: opts.headers || {},
    };
    let statusCode = 200;
    let body = null;
    let nextCalled = false;
    const res = {
        setHeader(k, v) { headers[k.toLowerCase()] = v; },
        status(code) { statusCode = code; return res; },
        json(obj) { body = obj; return res; },
        sendStatus(code) { statusCode = code; return res; },
    };
    const next = () => { nextCalled = true; };
    return { req, res, next, getState: () => ({ statusCode, body, headers, nextCalled }) };
}

test('containment: Host allowlist blocks DNS-rebinding hosts on normal routes', () => {
    const { req, res, next, getState } = mockReqRes({
        path: '/admin/ping',
        headers: { host: 'evil-rebinding.com:3000' },
    });
    hostAllowlistMiddleware(req, res, next);
    const st = getState();
    assert.equal(st.nextCalled, false);
    assert.equal(st.statusCode, 403);
});

test('containment: Host allowlist permits lab hostnames and Host-header lab route', () => {
    const allowed = mockReqRes({ path: '/', headers: { host: 'syntex.local' } });
    hostAllowlistMiddleware(allowed.req, allowed.res, allowed.next);
    assert.equal(allowed.getState().nextCalled, true);

    const labRoute = mockReqRes({ path: '/forgot-password-v2', method: 'POST', headers: { host: 'attacker.com' } });
    hostAllowlistMiddleware(labRoute.req, labRoute.res, labRoute.next);
    assert.equal(labRoute.getState().nextCalled, true);
});

test('containment: RCE routes block cross-origin and cross-site requests', () => {
    for (const p of ['/contact', '/admin/ping', '/admin/execute', '/template-preview']) {
        const crossOrigin = mockReqRes({
            path: p,
            method: 'POST',
            headers: { origin: 'https://evil.example' },
        });
        requireSameSiteForRce(crossOrigin.req, crossOrigin.res, crossOrigin.next);
        assert.equal(crossOrigin.getState().nextCalled, false, `${p} should block cross-origin`);
        assert.equal(crossOrigin.getState().statusCode, 403);

        const crossSite = mockReqRes({
            path: p,
            method: 'POST',
            headers: { 'sec-fetch-site': 'cross-site' },
        });
        requireSameSiteForRce(crossSite.req, crossSite.res, crossSite.next);
        assert.equal(crossSite.getState().nextCalled, false, `${p} should block sec-fetch-site: cross-site`);
        assert.equal(crossSite.getState().statusCode, 403);

        const sameSite = mockReqRes({
            path: p,
            method: 'POST',
            headers: { origin: 'http://syntex.local' },
        });
        requireSameSiteForRce(sameSite.req, sameSite.res, sameSite.next);
        assert.equal(sameSite.getState().nextCalled, true, `${p} should allow same-site`);
    }
});

test('containment: reflected CORS is scoped to API/GraphQL routes only', () => {
    const api = mockReqRes({ path: '/api/v1/users/1', headers: { origin: 'https://evil.example' } });
    corsMiddleware(api.req, api.res, api.next);
    assert.equal(api.getState().headers['access-control-allow-origin'], 'https://evil.example');
    assert.equal(api.getState().headers['access-control-allow-credentials'], 'true');

    const admin = mockReqRes({ path: '/admin/ping', headers: { origin: 'https://evil.example' } });
    corsMiddleware(admin.req, admin.res, admin.next);
    assert.equal(admin.getState().headers['access-control-allow-origin'], undefined);
    assert.equal(admin.getState().headers['access-control-allow-credentials'], undefined);
});
