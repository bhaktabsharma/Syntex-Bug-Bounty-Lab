## Summary

- What changed and why:

## Checklist

- [ ] `node --check` passes across `syntex-lab/backend`
- [ ] `node --test tests/containment.test.js` passes
- [ ] Tested in Docker Compose (`docker compose down -v && docker compose up --build -d --wait`)
- [ ] No real secrets or unintended host-exposure changes introduced
