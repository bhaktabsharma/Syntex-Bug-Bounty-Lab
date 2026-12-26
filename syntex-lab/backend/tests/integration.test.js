'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

function rawHttpRequest(urlStr, { method = 'GET', headers = {}, body = '' } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlStr);
        const req = http.request({
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            method,
            headers: {
                ...headers,
                ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}),
            },
        }, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: data }));
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

const BASE_URL = process.env.SYNTEX_BASE_URL;

if (!BASE_URL) {
    test('integration tests skipped when SYNTEX_BASE_URL is not set', { skip: 'Set SYNTEX_BASE_URL (e.g. http://127.0.0.1:13000) to run live integration tests' }, () => {});
} else {
    test('live: /health returns 200 ok', async () => {
        const res = await fetch(`${BASE_URL}/health`);
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.status, 'ok');
    });

    test('live: / renders local-only warning banner', async () => {
        const res = await fetch(`${BASE_URL}/`);
        assert.equal(res.status, 200);
        const html = await res.text();
        assert.match(html, /LOCAL-ONLY TRAINING ENVIRONMENT/i);
    });

    test('live: /program and /program/labs render lab registry', async () => {
        const prog = await fetch(`${BASE_URL}/program`);
        assert.equal(prog.status, 200);
        const labs = await fetch(`${BASE_URL}/program/labs`);
        assert.equal(labs.status, 200);
        const html = await labs.text();
        assert.match(html, /Lab Registry/i);
        assert.match(html, /sqli-login/);
    });

    test('live: SQLi login bypass works and benign wrong login fails', async () => {
        const benign = await fetch(`${BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'username=nonexistent_user&password=wrong_password',
            redirect: 'manual',
        });
        assert.equal(benign.status, 200);

        const sqli = await fetch(`${BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: encodeURIComponent('username') + '=' + encodeURIComponent("admin' -- ") + '&password=x',
            redirect: 'manual',
        });
        assert.ok(sqli.status === 302 || sqli.status === 200);
    });

    test('live: IDOR /api/v1/users/1 returns admin record and reflects CORS', async () => {
        const res = await fetch(`${BASE_URL}/api/v1/users/1`, {
            headers: { Origin: 'https://evil.example' },
        });
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('access-control-allow-origin'), 'https://evil.example');
        const data = await res.json();
        assert.ok(data.user || data.username || data.email);
    });

    test('live: RCE /admin/ping runs as non-root node user and blocks cross-origin', async () => {
        const blocked = await fetch(`${BASE_URL}/admin/ping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: 'role=admin',
                Origin: 'https://evil.example',
            },
            body: JSON.stringify({ host: '127.0.0.1' }),
        });
        assert.equal(blocked.status, 403);

        const allowed = await fetch(`${BASE_URL}/admin/ping`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: 'role=admin',
            },
            body: JSON.stringify({ host: '127.0.0.1; id' }),
        });
        assert.equal(allowed.status, 200);
        const data = await allowed.json();
        assert.match(data.stdout, /uid=1000\(node\)/);
    });

    test('live: Host-header allowlist blocks DNS rebinding but allows /forgot-password-v2 lab', async () => {
        const blocked = await rawHttpRequest(`${BASE_URL}/`, {
            headers: { Host: 'evil-rebinding.com' },
        });
        assert.equal(blocked.status, 403);

        const lab = await rawHttpRequest(`${BASE_URL}/forgot-password-v2`, {
            method: 'POST',
            headers: {
                Host: 'attacker.com',
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: 'email=admin@syntex.local',
        });
        assert.equal(lab.status, 200);
        assert.match(lab.text, /attacker\.com/);
    });
}
