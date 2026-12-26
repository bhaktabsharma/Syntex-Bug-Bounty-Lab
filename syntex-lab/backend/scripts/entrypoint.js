'use strict';

const { Pool } = require('pg');
const { seed } = require('../database/seed');

async function waitForDb(maxAttempts = 30, delayMs = 1000) {
    const pool = new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        database: process.env.DB_NAME || 'syntex_db',
        user: process.env.DB_USER || 'syntex_admin',
        password: process.env.DB_PASS || 'Synx@2024!Prod',
        connectionTimeoutMillis: 2000,
    });

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            await pool.query('SELECT 1');
            await pool.end();
            console.log(`[ENTRYPOINT] PostgreSQL ready (attempt ${attempt}/${maxAttempts}).`);
            return;
        } catch (err) {
            console.log(`[ENTRYPOINT] Waiting for PostgreSQL (${attempt}/${maxAttempts}): ${err.message}`);
            await new Promise((r) => setTimeout(r, delayMs));
        }
    }
    await pool.end();
    throw new Error('PostgreSQL did not become ready in time.');
}

async function main() {
    await waitForDb();
    await seed();
    const { startServer } = require('../server');
    startServer();
}

main().catch((err) => {
    console.error('[ENTRYPOINT] Fatal startup error:', err.message);
    process.exit(1);
});
