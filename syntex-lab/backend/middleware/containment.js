'use strict';

const fs = require('fs');

const ALLOWED_LAB_HOSTS = new Set([
    'localhost',
    '127.0.0.1',
    'app',
    'syntex.local',
    'www.syntex.local',
    'program.syntex.local',
    'bounty.syntex.local',
    'api.syntex.local',
    'admin.syntex.local',
    'cdn.syntex.local',
    'staging.syntex.local',
    'dev.syntex.local',
]);

// Paths where arbitrary Host header is part of the intentional lab lesson
const HOST_HEADER_LAB_PATHS = ['/forgot-password-v2'];

// Routes with RCE / dangerous sinks that must not be driven cross-origin
const RCE_PROTECTED_PREFIXES = [
    '/contact',
    '/admin',
    '/template-preview',
];

function isRunningInContainer() {
    if (process.env.SYNTEX_IN_CONTAINER === '1') return true;
    try {
        return fs.existsSync('/.dockerenv');
    } catch (_) {
        return false;
    }
}

function assertLabContainment() {
    if (isRunningInContainer()) return;
    if (process.env.SYNTEX_ALLOW_HOST_RUN === '1') {
        console.warn('[SYNTEX WARNING] Running directly on host with SYNTEX_ALLOW_HOST_RUN=1. Binding to loopback only.');
        return;
    }
    console.error('');
    console.error('========================================================================');
    console.error('  [SYNTEX CONTAINMENT BLOCK] Refusing to start directly on host!');
    console.error('  This application contains intentional RCE and security flaws.');
    console.error('  Recommended: cd syntex-lab && docker compose up --build');
    console.error('  If you intentionally want to run on localhost only, set:');
    console.error('    SYNTEX_ALLOW_HOST_RUN=1 npm start');
    console.error('========================================================================');
    console.error('');
    process.exit(1);
}

function extractHostname(hostHeader) {
    if (!hostHeader || typeof hostHeader !== 'string') return '';
    const trimmed = hostHeader.trim().toLowerCase();
    // IPv6 bracketed host
    if (trimmed.startsWith('[')) {
        const end = trimmed.indexOf(']');
        return end !== -1 ? trimmed.slice(1, end) : trimmed;
    }
    return trimmed.split(':')[0];
}

function hostAllowlistMiddleware(req, res, next) {
    const reqPath = (req.path || '').toLowerCase();
    if (HOST_HEADER_LAB_PATHS.some((p) => reqPath === p || reqPath.startsWith(p + '/'))) {
        return next();
    }

    const hostname = extractHostname(req.headers.host);
    if (!hostname || ALLOWED_LAB_HOSTS.has(hostname)) {
        return next();
    }

    return res.status(403).json({
        error: 'Disallowed Host header (DNS-rebinding protection)',
        allowed: Array.from(ALLOWED_LAB_HOSTS),
    });
}

function isAllowedOrigin(originHeader) {
    if (!originHeader || typeof originHeader !== 'string') return false;
    try {
        const url = new URL(originHeader);
        return ALLOWED_LAB_HOSTS.has(url.hostname.toLowerCase());
    } catch (_) {
        return false;
    }
}

function requireSameSiteForRce(req, res, next) {
    const reqPath = (req.path || '').toLowerCase();
    const isProtected = RCE_PROTECTED_PREFIXES.some(
        (p) => reqPath === p || reqPath.startsWith(p + '/')
    );
    if (!isProtected) return next();

    const secFetchSite = (req.headers['sec-fetch-site'] || '').toLowerCase();
    if (secFetchSite === 'cross-site') {
        return res.status(403).json({
            error: 'Cross-site requests to command/template execution labs are blocked.',
        });
    }

    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
        return res.status(403).json({
            error: 'Cross-origin requests to command/template execution labs are blocked.',
        });
    }

    return next();
}

module.exports = {
    ALLOWED_LAB_HOSTS,
    isRunningInContainer,
    assertLabContainment,
    hostAllowlistMiddleware,
    requireSameSiteForRce,
    extractHostname,
    isAllowedOrigin,
};
