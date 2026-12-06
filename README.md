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
npm run dev:server                       # API on http://localhost:3000
npm run dev:mobile                       # Expo dev server
```

## Scripts

| Command             | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run typecheck` | TypeScript check in every workspace |
| `npm test`          | Unit and API tests (Vitest)         |
| `npm run lint`      | ESLint                              |
| `npm run format`    | Prettier                            |
| `npm run build`     | Production build of the server      |
