# Installation Context

- Repos: frontend = this repo (branch `main`); backend = `salon-erp-be/` (separate repo, branch `staging`).
- Backend runs in Docker from `salon-erp-be/docker-compose.yml`: containers `salon-erp-backend`, `salon-erp-postgres`, `salon-erp-redis`; nginx proxy `salon-erp-proxy`.
- Frontend: React + Vite. `npm ci && npm run build` produces `dist/`.
- Postgres on dev: container `salon-repo-pg`, host port 5435. Dev backend port 5002, dev frontend port 5173.
- After deploy: run `prisma/sql/perf-indexes.sql` once on non-dev databases; use "Apply shift rules" in the app.
- Server clock is UTC; timestamps are stored as IST-as-UTC.
- Never commit `.env` files or secrets.
