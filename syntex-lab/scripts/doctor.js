#!/usr/bin/env node
'use strict';

/**
 * Syntex Lab Doctor — checks Node, Docker, Compose, ports, and local DNS setup.
 */

const net = require('net');
const dns = require('dns').promises;
const { execFileSync } = require('child_process');

function checkCommand(cmd, args) {
    try {
        const out = execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
        return { ok: true, output: out.split('\n')[0] };
    } catch (err) {
        return { ok: false, error: err.message };
    }
}

function checkPortFree(port, host = '127.0.0.1') {
    return new Promise((resolve) => {
        const srv = net.createServer();
        srv.once('error', (err) => resolve({ port, free: false, code: err.code }));
        srv.once('listening', () => srv.close(() => resolve({ port, free: true })));
        srv.listen(port, host);
    });
}

async function main() {
    console.log('=== Syntex Lab Doctor ===\n');

    const nodeMajor = parseInt(process.versions.node.split('.')[0], 10);
    console.log(`[Node] ${process.version} (${nodeMajor >= 18 ? 'OK' : 'UPGRADE RECOMMENDED >=18'})`);

    const docker = checkCommand('docker', ['--version']);
    console.log(`[Docker] ${docker.ok ? docker.output : 'NOT FOUND — install Docker Engine/Desktop'}`);

    const compose = checkCommand('docker', ['compose', 'version']);
    console.log(`[Compose] ${compose.ok ? compose.output : 'NOT FOUND — install Docker Compose v2'}`);

    const ports = [
        { port: Number(process.env.SYNTEX_HTTP_PORT || 80), label: 'HTTP (nginx)' },
        { port: Number(process.env.SYNTEX_APP_PORT || 3000), label: 'App (direct)' },
        { port: Number(process.env.SYNTEX_DNS_PORT || 5353), label: 'DNS (dnsmasq)' },
    ];

    console.log('\n[Ports on 127.0.0.1]');
    for (const p of ports) {
        const res = await checkPortFree(p.port);
        if (res.free) {
            console.log(`  ✓ ${p.port} (${p.label}) — free`);
        } else {
            console.log(`  ! ${p.port} (${p.label}) — in use (${res.code}). Override with env var in docker compose.`);
        }
    }

    console.log('\n[Hosts / DNS]');
    for (const host of ['syntex.local', 'program.syntex.local']) {
        try {
            const addr = await dns.lookup(host);
            console.log(`  ✓ ${host} -> ${addr.address}`);
        } catch (_) {
            console.log(`  ! ${host} not resolved. Add 127.0.0.1 ${host} to /etc/hosts (or use localhost:3000).`);
        }
    }

    console.log('\nDone. Run "cd syntex-lab && docker compose up --build" to start.');
}

main().catch((err) => {
    console.error('[Doctor] Error:', err.message);
    process.exit(1);
});
