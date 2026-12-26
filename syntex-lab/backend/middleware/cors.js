'use strict';

// VULNERABILITY (Scoped): CORS misconfiguration on API / GraphQL lab routes
// Reflects any Origin header with Allow-Credentials: true on /api/v1, /api/v2, /graphql
// Non-API routes (including /admin, /contact, /template-preview) do NOT reflect arbitrary origins.

const CORS_LAB_PREFIXES = ['/api/v1', '/api/v2', '/graphql'];

function corsMiddleware(req, res, next) {
    const reqPath = (req.path || '').toLowerCase();
    const isCorsLabRoute = CORS_LAB_PREFIXES.some(
        (p) => reqPath === p || reqPath.startsWith(p + '/')
    );

    const origin = req.headers.origin;

    if (isCorsLabRoute) {
        if (origin) {
            // VULNERABILITY: Reflects attacker-controlled origin on lab API routes
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Access-Control-Allow-Credentials', 'true');
        } else {
            res.setHeader('Access-Control-Allow-Origin', '*');
        }
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key, X-Requested-With');
        res.setHeader('Access-Control-Expose-Headers', 'X-Auth-Token, X-Session-ID');
    }

    // Intentional fingerprinting headers
    res.setHeader('X-Powered-By', 'Syntex/2.4.1 Node.js/20 Express/4.18');
    res.setHeader('X-Syntex-Version', '2.4.1');
    res.setHeader('X-Request-ID', Math.random().toString(36).slice(2));

    if (req.method === 'OPTIONS') {
        return res.sendStatus(isCorsLabRoute ? 204 : 403);
    }

    next();
}

module.exports = corsMiddleware;
