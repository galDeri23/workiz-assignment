# Workiz Payments

A React Native (Expo) app for field technicians to collect card and check payments, backed by a Node.js (Fastify) + Redis server.

> 🚧 Work in progress.

## Repository layout

```
apps/mobile      Expo React Native app (TypeScript, expo-router)
apps/server      Fastify API (TypeScript) + Redis
packages/shared  Zod schemas & validation rules shared by app and server
```

`packages/shared` is consumed as TypeScript source by both apps (no build step); the server bundles it into its production build with `tsup`.

## Requirements

- Node 22+ (see `.nvmrc`)
- Docker (for local Redis)
- Android device or emulator with a development build (OCR uses a native module, so Expo Go is not enough)

## Getting started

```bash
npm install
npm run redis:up                         # Redis on localhost:6379
cp apps/server/.env.example apps/server/.env
npm run seed -w @workiz/server -- --reset  # optional: ~3 weeks of demo payments
npm run dev:server                       # API on http://localhost:3000
npm run dev:mobile                       # Expo dev server
```

Tests for the server use the same local Redis (DB 15, flushed per test), so run `npm run redis:up` first.

## Scripts

| Command             | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run typecheck` | TypeScript check in every workspace |
| `npm test`          | Unit and API tests (Vitest)         |
| `npm run lint`      | ESLint                              |
| `npm run format`    | Prettier                            |
| `npm run build`     | Production build of the server      |

## API

Live server: **https://server-production-fff77638.up.railway.app** (Railway, with Redis). Try `GET /health`.

All routes except `/health` and `/auth/login` need `Authorization: Bearer <token>`. Errors always look like `{ "error": { "code", "message", "fields"? } }`.

| Route                     | Notes                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `POST /auth/login`        | `{ email, password }` → `{ token, expiresAt }` (7 days). Rate limited                                              |
| `POST /payments`          | Card or check payment. Requires an `Idempotency-Key` header; a retry with the same key returns the original result |
| `GET /payments`           | Reports: `from`, `to` (ISO), `method`, `status`, `limit`, `cursor` → `{ items, nextCursor, summary }`              |
| `GET /payments/:id`       | One payment                                                                                                        |
| `GET /stats?tz=Area/City` | Home dashboard numbers in the technician's time zone                                                               |
| `GET /health`             | Liveness + Redis check                                                                                             |

### Demo data

**No real charges.** There is no payment processor behind this server: it validates, simulates the outcome, and stores the result. Full card numbers and CVVs are never stored.

- Login: `tech@demo.com` / `Payments123!` (configurable via `DEMO_EMAIL` / `DEMO_PASSWORD`)
- Approved card: `4242 4242 4242 4242`, any future expiry, any CVV
- Declined: any amount ending in `.13`, or card `4000 0000 0000 0002`
- With `SIMULATE_FAILURES=true` (default), payments take 0.3–1.5 s and ~10% fail with a retryable `503`
