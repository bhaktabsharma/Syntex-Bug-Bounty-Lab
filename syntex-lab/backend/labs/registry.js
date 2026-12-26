'use strict';

/**
 * Modular Lab Registry for Syntex Lab.
 * Combines database vuln_flags with static metadata so every lab has
 * id, category, difficulty, route, verifier, and hint information.
 */

const STATIC_LABS = [
    { id: 'sqli-login', title: 'SQL Injection — Login Bypass', category: 'SQL Injection', difficulty: 'easy', severity: 'critical', route: 'POST /login', verifier: 'flag', hintSlug: 'sqli-login' },
    { id: 'sqli-search', title: 'SQL Injection — Search UNION Dump', category: 'SQL Injection', difficulty: 'medium', severity: 'high', route: 'GET /search?q=', verifier: 'flag', hintSlug: 'sqli-search' },
    { id: 'sqli-products', title: 'SQL Injection — Products ORDER BY', category: 'SQL Injection', difficulty: 'medium', severity: 'medium', route: 'GET /products?sort=', verifier: 'flag', hintSlug: 'sqli-products' },
    { id: 'xss-reflected', title: 'Reflected XSS — Search Results', category: 'XSS', difficulty: 'easy', severity: 'medium', route: 'GET /search?q=', verifier: 'flag', hintSlug: 'xss-reflected' },
    { id: 'xss-stored-comments', title: 'Stored XSS — Blog Comments', category: 'XSS', difficulty: 'easy', severity: 'high', route: 'POST /blog/:id/comment', verifier: 'flag', hintSlug: 'xss-stored-comments' },
    { id: 'xss-dom', title: 'DOM XSS — URL Parameters', category: 'XSS', difficulty: 'easy', severity: 'medium', route: 'GET /?message=', verifier: 'flag', hintSlug: 'xss-dom' },
    { id: 'idor-profile-admin', title: 'IDOR — Admin via API (No Auth)', category: 'IDOR', difficulty: 'easy', severity: 'critical', route: 'GET /api/v1/users/1', verifier: 'flag', hintSlug: 'idor-profile-admin' },
    { id: 'idor-orders', title: 'IDOR — Order #6 License Key', category: 'IDOR', difficulty: 'easy', severity: 'high', route: 'GET /orders/6', verifier: 'flag', hintSlug: 'idor-orders' },
    { id: 'idor-tickets', title: 'IDOR — Ticket #3 Internal Staff Notes', category: 'IDOR', difficulty: 'easy', severity: 'high', route: 'GET /tickets/3', verifier: 'flag', hintSlug: 'idor-tickets' },
    { id: 'developer-secrets', title: 'IDOR — Developer Account Secrets', category: 'IDOR', difficulty: 'medium', severity: 'high', route: 'GET /profile/6', verifier: 'flag', hintSlug: 'developer-secrets' },
    { id: 'cmdi-contact', title: 'OS Command Injection — Contact Form', category: 'Command Injection', difficulty: 'medium', severity: 'critical', route: 'POST /contact', verifier: 'flag', hintSlug: 'cmdi-contact' },
    { id: 'cmdi-ping', title: 'OS Command Injection — Admin Ping', category: 'Command Injection', difficulty: 'medium', severity: 'critical', route: 'POST /admin/ping', verifier: 'flag', hintSlug: 'cmdi-ping' },
    { id: 'admin-cookie-bypass', title: 'Broken Access Control — Forged Role Cookie', category: 'Broken Access Control', difficulty: 'easy', severity: 'critical', route: 'GET /admin', verifier: 'flag', hintSlug: 'admin-cookie-bypass' },
    { id: 'ssti-template', title: 'SSTI — EJS Template Injection (RCE)', category: 'SSTI', difficulty: 'hard', severity: 'critical', route: 'POST /template-preview', verifier: 'flag', hintSlug: 'ssti-template' },
    { id: 'host-header-inject', title: 'Host Header Injection — Password Reset', category: 'Host Header Injection', difficulty: 'medium', severity: 'high', route: 'POST /forgot-password-v2', verifier: 'flag', hintSlug: 'host-header-inject' },
    { id: 'crlf-injection', title: 'CRLF Injection — Response Splitting', category: 'CRLF Injection', difficulty: 'medium', severity: 'medium', route: 'GET /redirect-v2?url=', verifier: 'flag', hintSlug: 'crlf-injection' },
    { id: 'xxe-injection', title: 'XXE — External Entity Local File Read', category: 'XXE', difficulty: 'medium', severity: 'high', route: 'POST /xml-upload', verifier: 'flag', hintSlug: 'xxe-injection' },
    { id: 'mass-assignment', title: 'Mass Assignment — Role Escalation via API', category: 'Mass Assignment', difficulty: 'medium', severity: 'high', route: 'PUT /api/v1/profile-update', verifier: 'flag', hintSlug: 'mass-assignment' },
    { id: 'prototype-pollution', title: 'Prototype Pollution — __proto__ Taint', category: 'Prototype Pollution', difficulty: 'hard', severity: 'high', route: 'POST /api/v1/merge', verifier: 'flag', hintSlug: 'prototype-pollution' },
    { id: 'ai-prompt-inject', title: 'AI / LLM Prompt Injection — System Leak', category: 'AI/LLM', difficulty: 'medium', severity: 'high', route: 'POST /ai-assistant', verifier: 'flag', hintSlug: 'ai-prompt-inject' },
];

async function getRegistryLabs(db, userId = null) {
    const dbFlags = await db.query(
        `SELECT slug, vuln_title, category, severity, points, difficulty, endpoint, location_hint, is_active
         FROM vuln_flags WHERE is_active = true ORDER BY category, points DESC`
    ).catch(() => ({ rows: [] }));

    let solvedSet = new Set();
    if (userId) {
        const solved = await db.query(
            `SELECT flag_slug FROM user_flags WHERE user_id = $1`,
            [userId]
        ).catch(() => ({ rows: [] }));
        solvedSet = new Set(solved.rows.map((r) => r.flag_slug));
    }

    if (dbFlags.rows.length > 0) {
        return dbFlags.rows.map((row) => ({
            id: row.slug,
            title: row.vuln_title,
            category: row.category,
            difficulty: row.difficulty || 'medium',
            severity: row.severity || 'medium',
            points: row.points || 100,
            route: row.endpoint || '/',
            hintSlug: row.slug,
            solved: solvedSet.has(row.slug),
        }));
    }

    return STATIC_LABS.map((lab) => ({
        ...lab,
        points: 100,
        solved: solvedSet.has(lab.id),
    }));
}

module.exports = {
    STATIC_LABS,
    getRegistryLabs,
};
