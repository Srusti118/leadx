# LeadX — B2B Lead Generation & Enrichment Platform

Full-stack B2B lead discovery, automated search dorking, domain parsing, DNS MX email verification, segmented campaign lists, and rate-limited CSV/Webhook exports.

## Architecture

- **`packages/shared`**: Shared Zod validation schemas, TypeScript domain types, search dork compiler (`buildDorkQueryString`), and presets used across both API and React frontend.
- **`apps/api`**: Node.js + Express + TypeScript + Prisma ORM + PostgreSQL + Better Auth + OpenAPI Swagger UI (`/api-docs`).
  - **Authentication**: Better Auth with email/password sign-in/up, 30-day HTTP-only session cookies, CSRF origin validation, and optional Google & GitHub OAuth via `.env`.
  - **Search Dorking & Domain Parsing**: Search provider cascade (Serper, Google CSE, or built-in DuckDuckGo HTML parser) paired with an SSRF-guarded Cheerio crawler extracting contacts, company metadata, social profiles, and tech stack signals.
  - **Email Verification & Deduplication**: RFC syntax validation, disposable/typo/role-account detection, live DNS `MX` + `SPF` + `DMARC` lookups, weighted confidence scoring (0–100), and per-workspace email deduplication.
  - **Rate-Limited Background Exports**: RFC-4180 CSV generation (with spreadsheet formula injection protection) and HMAC-SHA256 signed webhook batching with delivery audit logs and a built-in sandbox receiver (`/api/exports/webhook-sandbox`).
- **`apps/web`**: React 19 + TypeScript + Vite + Tailwind CSS v4 + TanStack Query v5 + React Hook Form + Zod.

---

## Quick Start (Docker Compose — Zero Local DB Setup)

```bash
docker compose up --build
```

- **Web Workspace**: `http://localhost:3000`
- **API & Swagger Docs**: `http://localhost:4000/api-docs`

To seed the demo account (`demo@leadx.app` / `LeadXDemo#2026`) inside Docker:

```bash
docker compose exec api pnpm db:seed
```

---

## Local Development Setup

### 1. Install dependencies
```bash
pnpm install
```

### 2. Configure environment variables
Copy the `.env.example` templates (already pre-populated in `apps/api/.env` and `apps/web/.env` for local dev):
- `apps/api/.env` — Set `DATABASE_URL` and `BETTER_AUTH_SECRET` (min 32 chars).
- `apps/web/.env` — Leave `VITE_API_URL` blank locally so Vite proxies `/api/*` to `http://localhost:4000`.

### 3. Run PostgreSQL migrations & seed
```bash
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
```

### 4. Start API + Web concurrently
```bash
pnpm dev
```

- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000`
- **Swagger UI**: `http://localhost:4000/api-docs`

---

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Run Express API and Vite React app concurrently |
| `pnpm build` | Build `@leadx/shared`, `@leadx/api`, and `@leadx/web` |
| `pnpm typecheck` | Run strict TypeScript typechecking across all workspaces |
| `pnpm lint` | Run ESLint across all packages and apps |
| `pnpm test` | Run Vitest unit and component tests |
| `pnpm db:migrate:deploy` | Apply committed Prisma SQL migrations |
| `pnpm db:seed` | Seed demo account, sample B2B leads, and campaign |

---

## Production Hosting

### Option A: Render (One-Click Blueprint)
`render.yaml` provisions:
1. Managed PostgreSQL (`leadx-db`)
2. Dockerized Express API (`leadx-api`) with automatic `prisma migrate deploy` on boot
3. Static React bundle (`leadx-web`) with SPA rewrites

Set `BETTER_AUTH_URL`, `CLIENT_URL`, `CORS_ORIGINS`, and `VITE_API_URL` in Render's environment dashboard.

### Option B: Vercel (Frontend) + Railway/Render/Fly (API + Postgres)
- Deploy `apps/web` to Vercel (uses `apps/web/vercel.json` for SPA fallback) with `VITE_API_URL=https://your-api-domain.com`.
- Deploy `apps/api` using `apps/api/Dockerfile` with `CLIENT_URL=https://your-vercel-domain.vercel.app` and `CORS_ORIGINS=https://your-vercel-domain.vercel.app`.
