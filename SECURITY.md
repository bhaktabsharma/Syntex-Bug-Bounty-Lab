# Security Policy

## Scope of This Repository

**Syntex-Bug-Bounty-Lab** is an **intentionally vulnerable** training application. Vulnerabilities inside `syntex-lab/backend/routes/` (such as SQL injection, XSS, IDOR, SSTI, XXE, and command injection labs) are deliberate educational lessons.

## Reporting Unintended / Containment Vulnerabilities

Please report any **containment bypass** (for example, a way for the lab to start bound to `0.0.0.0` on a bare host without `SYNTEX_ALLOW_HOST_RUN=1`, escape the Docker network/read-only rootfs, or leak real credentials) privately via GitHub Security Advisories or by contacting the maintainer directly.

Do **not** deploy this repository on any public, shared, or production network.
