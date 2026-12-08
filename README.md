# Workiz Payments

A React Native (Expo) app for field technicians to collect **card** and **check** payments on the job, backed by a Node.js (Fastify) + Redis API.

- **Android APK:** [download](https://expo.dev/artifacts/eas/fREYYTj6mocOyR8FcajWKOSDj7a0qWEJm0KC2JQT7Fw.apk) (Android 8+, allow installs from your browser)
- **Demo video:** _coming soon_
- **Live API:** https://server-production-fff77638.up.railway.app (`GET /health`)

## Try it

1. Install the APK on an Android phone and open **Workiz Payments**.
2. Tap **Use demo account** (`tech@workiz.com` / `Workiz123!`) and log in.
3. Tap the yellow **+** on any screen: enter the amount and customer, pick **Scan card**, **Type card manually** or **Check**, choose a tip and **Approve payment**. Back on Home the new payment turns green **DONE**.

**No real money moves.** There is no payment processor behind the server: it validates the payment, simulates the outcome and stores the result.

| To see              | Use                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| An approved card    | `4242 4242 4242 4242`, any future expiry, any CVV                                                                                  |
| A declined payment  | Any amount ending in `.13` (e.g. `50.13`; tips are whole dollars, so the total still ends in `.13`), or card `4000 0000 0000 0002` |
| Retries and loading | Every payment takes 0.3–1.5 s and ~10% fail once with a retryable error; the app retries by itself                                 |
| Card scan           | **Scan card** on the card form, then point at the front of a card                                                                  |
| Check scan          | Choose **Check** as the payment method and scan the front of a check                                                               |

The server is seeded with three weeks of demo payments, so Home and Reports have data from the start.

## What's in the app

| Requirement                          | How it's met                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login, session survives restart      | Token in the Android keystore (`expo-secure-store`), restored behind the splash screen. A 401 signs out with a "session expired" message                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Home stats ("surprise us")           | One Home, ordered from "now" to "over time", each group titled with the question it answers. **Today:** total against the **daily goal ring**, trend vs. yesterday at the same time, and one line on where the day is heading (when you'll hit the goal at your usual pace, or ~how many more jobs at your average). **Latest payments.** **Needs follow-up:** declined payments nobody collected since, with one-tap **Retry** that fills in the customer and amount. **Money** (7 days): total and trend with daily bars, **take-home** after estimated card fees and what checks saved, average and top payment, card share, success rate. **Your rhythm** (4 weeks): payment-day **streak**, best day, a **heatmap**, **busy hours**. **Customers:** top 3 |
| Add Payment from any screen          | Yellow floating **+** on every main screen, then a Workiz-style flow: Collect payment → card or check → **Add a tip?** (15/20/25 %, custom, none) → Processing → DONE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Card: manual or scan                 | Manual form with live validation (Luhn, brand, expiry, CVV length per brand) or the **live camera scanner**, which fills number, expiry and name (soft red frame until a card is in view, then green; the digits show as they are read; each digit is voted across frames and must pass Luhn); the CVV is always typed                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Check: scan only                     | The same **live camera scanner** reads the check (each field must read the same in two frames), with the **ML Kit document scanner** as a backup; routing, account and check number are read from the MICR line and shown read-only. Anything missing → rescan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Real camera, OCR behind an interface | `OcrService` with an on-device ML Kit implementation and a `MockOcrService`; screens only see the interface                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Validation on client and server      | One set of Zod schemas and rules in `packages/shared`, used by the forms and re-run by the server on every request                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| No duplicate charges                 | One `Idempotency-Key` per payment attempt, reused by every retry; the server stores the result and replays it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Never store full card number / CVV   | The server keeps brand + last 4 + expiry only; the app clears card data from memory once a result arrives; scanned images are deleted right after reading                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Reports with filters                 | Day / Week / Month with ‹ › to go back, any **date range** picked on a calendar, or **all time**; method and status filters with counts, totals, and a day-grouped list loaded 25 at a time                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| AI assistant (extra)                 | Middle tab **Ask Workiz**: ask by typing or by **push-to-talk voice** (hold the mic, let go to send, slide to cancel). Ready-made questions to tap. Each message shows Sending… → Sent, then status words while it works ("Searching your payments…", "Gathering insights…"), then the answer **streams in** with a typing effect. OpenAI runs on the server only, with read-only tools over the payments, so every number comes from real data; the model never sees full card numbers, and recordings are deleted after transcription                                                                                                                                                                                                                        |

## Validation rules

The brief leaves the rules to us, so these come from the card networks' and banks' own formats. They live once in `packages/shared`: the app checks each field as you type, and the server runs the same checks again on every request.

| Field          | Rule                                                                                                                                                                                                                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Amount         | More than $0, at most 2 decimals, up to $100,000 per payment                                                                                                                                                                                                                                    |
| Tip            | Whole dollars (15 / 20 / 25 % rounded down, or a custom amount up to the amount itself); the total must still fit the amount rule                                                                                                                                                               |
| Customer name  | 2–60 characters after trimming: letters in any language, spaces, `'`, `-`, `.`                                                                                                                                                                                                                  |
| Card number    | Digits only (spaces and dashes are ignored). Brand from the first digits: Visa `4`, Mastercard `51–55` or `2221–2720`, Amex `34`/`37`, Discover `6011`, `644–649`, `65`. Length must fit the brand (Visa 13/16/19, Mastercard 16, Amex 15, Discover 16–19), and the **Luhn checksum** must pass |
| Expiry         | `MM/YY`, month 01–12, not earlier than the current month, at most 20 years ahead                                                                                                                                                                                                                |
| CVV            | 3 digits, or 4 for Amex. The server checks it and never stores it                                                                                                                                                                                                                               |
| Name on card   | 2–26 Latin letters, spaces, `'`, `-`, `.` (26 is the embossing limit)                                                                                                                                                                                                                           |
| Routing number | Exactly 9 digits; the first two must be a Federal Reserve prefix (`00–12`, `21–32`, `61–72`, `80`) and the **ABA checksum** must pass: `3(d1+d4+d7) + 7(d2+d5+d8) + (d3+d6+d9)` divisible by 10                                                                                                 |
| Account number | 4–17 digits                                                                                                                                                                                                                                                                                     |
| Check number   | 1–10 digits, not all zeros                                                                                                                                                                                                                                                                      |

Scanning goes through the same rules: a misread card or MICR line fails a checksum and asks for a rescan instead of filling in a wrong number.

## Architecture

```
┌───────────────────────── Android app (Expo, React Native) ─────────────────────────┐
│ expo-router screens ── TanStack Query ── apiRequest (timeout, typed errors, 401)   │
│ react-hook-form + Zod (from packages/shared)                                       │
│ expo-camera ──▶ OcrService (ML Kit · mock) ──▶ card / MICR parsers                 │
└──────────────────────────────────────┬─────────────────────────────────────────────┘
                                       │ HTTPS + JWT, Idempotency-Key
┌──────────────────────────────────────▼─────────────────────────────────────────────┐
│ Fastify API (Railway) ── same Zod schemas ── idempotency ── simulated gateway      │
└──────────────────────────────────────┬─────────────────────────────────────────────┘
                                       │
                         Redis: payment:{id} (JSON) + payments:by_time (sorted set)
                                idem:{user}:{key} (status, HMAC of the body, result)
```

| Layer   | Stack                                                                                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App     | Expo SDK 58 (React Native 0.88, React 19, new architecture), expo-router, TanStack Query, react-hook-form, expo-camera, ML Kit text recognition (`expo-text-extractor`), react-native-svg |
| Server  | Node 22, Fastify 5, `@fastify/jwt`, `@fastify/rate-limit`, ioredis, Luxon (time zones), Docker on Railway                                                                                 |
| Shared  | TypeScript + Zod schemas and pure validation (Luhn, card brands, expiry, ABA routing checksum, money parsing)                                                                             |
| Tooling | npm workspaces, Vitest, ESLint, Prettier, GitHub Actions, EAS Build                                                                                                                       |

### Key decisions

- **Idempotency.** `POST /payments` needs an `Idempotency-Key`. The server claims the key with `SET NX` and stores the finished result for 24 h, so a retry returns the original payment (`Idempotent-Replayed: true`) instead of charging again. A duplicate that arrives while the first is still running gets `409`; the same key with a different body gets `422`. The body fingerprint is an HMAC, because a plain hash of a card number can be brute-forced. The payment, its time index and the idempotency record are written in one `MULTI`.
- **Retries in the app.** Network errors, timeouts, `5xx` and `409` are retried automatically with backoff (0.5 → 1 → 2 s, or the server's `Retry-After`), always with the same key. "Try again" after a failure reuses it too; editing the payment starts a new attempt.
- **OCR on the device.** ML Kit runs offline and free, and card or check images never leave the phone. Misreads are caught by checksums: card numbers must pass Luhn and match a brand, routing numbers must pass the ABA checksum. If ML Kit proves unreliable on real MICR lines, a server-side provider can be added behind the same `OcrService` interface.
- **Time zones.** Stats and reports use the technician's time zone (`?tz=` for stats; reports send exact instants), so "today" and "this week" match the phone, including daylight-saving days.
- **Reports pagination** uses a keyset cursor (time + id of the last item), which stays correct when new payments arrive between pages. Totals come from the server and cover the whole result, not just the loaded page.
- **Redis as the store.** Fine at this scale. At larger scale I'd add per-method/status indexes or move payments to a SQL database.

## Card and check data

**Nothing sensitive is stored, so there is nothing sensitive to encrypt or leak.**

| Data                                  | Stored?                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------ |
| Full card number, CVV                 | Never. The server uses them in memory for the charge and drops them      |
| Card brand, last 4, expiry month/year | Yes, to show the payment ("Visa •••• 4242")                              |
| Check account number                  | Last 4 only                                                              |
| Routing number, check number          | Yes. A routing number is a public bank identifier printed on every check |

- **Logs:** request bodies aren't logged, and card number, CVV and the `Authorization` header are redacted in case one ever is.
- **Idempotency:** the stored fingerprint of a request is an HMAC with a server secret, not the body, so a card number can't be recovered from it.
- **Errors:** validation errors return a message per field ("Card number is not valid"), never the value that was sent.
- **On the phone:** card details live in memory only while the payment screen is open. Scans are read on the device and both photos are deleted right after; no image is kept or uploaded. The session token is in the Android keystore.
- **In transit:** HTTPS to the API.
- **Ask Workiz:** the model sees at most the last 4 digits of a card. Recordings are deleted after transcription.
- **Tested:** the payments tests check that the full number and CVV aren't in Redis or in the response; the assistant tests check that only the last 4 digits reach the model.

**In production** the card wouldn't reach this server at all: the app would tokenize it with the processor's SDK (e.g. Stripe Terminal for card-present payments) and the API would only see a token, which keeps the backend out of PCI DSS scope. Customer names would be encrypted at rest, and replaced with aliases before anything is sent to an AI model.

## Running locally

Requirements: Node 22+ (`.nvmrc`), Docker (for Redis). For the app on a phone: an Android device or emulator.

```bash
npm install
npm run redis:up                            # Redis on localhost:6379
cp apps/server/.env.example apps/server/.env
npm run seed -w @workiz/server -- --reset   # optional: ~3 weeks of demo payments
npm run dev:server                          # API on http://localhost:3000
```

The app talks to the live server by default. To use a local one, set `EXPO_PUBLIC_API_URL` (e.g. `http://<your-computer's-IP>:3000`).

- **On Android:** camera and ML Kit are native modules, so Expo Go can't run the app. Build it with `npx expo run:android` (needs Android Studio) or install the APK from EAS.
- **In a browser (quick preview):** `npm run dev:mobile`, then press `w`. Everything works except native scanning: the web build uses the mock OCR with sample card and check text, and says so on screen.
- **Mock OCR on a phone:** build with `EXPO_PUBLIC_OCR=mock`. The camera stays real; only the text comes from samples.

Build the APK: `cd apps/mobile && npx eas-cli build --platform android --profile preview`.

## Tests

```bash
npm run redis:up   # the server tests use local Redis (DB 15, flushed per test)
npm test
```

- **`packages/shared`**: 131 unit tests for every validation rule (Luhn, brands, expiry edges, ABA checksum, amounts, names).
- **`apps/server`**: 59 API tests with real Redis: auth, validation, idempotent replay, concurrent duplicates, key reuse with a different body, simulated failures, declines, reports pagination, stats and insights in different time zones, unpaid declines, fee estimates, the typical-day curve, and the assistant (tools over real data with a scripted model, streaming events, transcription, card privacy).
- **`apps/mobile`**: 188 tests for the app's logic: customer search (returning vs new), the chat (history, streamed events, typing pace, status words, Hebrew detection, UTF-8 decoding) and voice helpers, retry/backoff, input formatting, the card and MICR parsers, the live scan sessions (voting across frames), report ranges and the date-range calendar, tips, insights (pace from history or a flat workday, jobs to go, the Today outlook line, peak hours, heatmap), stats formatting.

CI (GitHub Actions) runs lint, format check, typecheck, all tests against a Redis service, and the server build on every push.

## API

All routes except `/health` and `/auth/login` need `Authorization: Bearer <token>`. Errors always look like `{ "error": { "code", "message", "fields"? } }`, with `fields` keyed by path (e.g. `card.number`) so the app can show them under the right input.

| Route                        | Notes                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`           | `{ email, password }` → `{ token, expiresAt }` (7 days). Rate limited to 10/min                                                          |
| `POST /payments`             | Card or check payment. Requires `Idempotency-Key`; a retry with the same key returns the original result                                 |
| `GET /payments`              | Reports: `from`, `to` (ISO), `method`, `status`, `limit`, `cursor` → `{ items, nextCursor, summary }`                                    |
| `GET /payments/:id`          | One payment                                                                                                                              |
| `GET /stats?tz=Area/City`    | Home dashboard numbers in the technician's time zone                                                                                     |
| `GET /customers`             | Everyone who has paid before, most recent first: name, paid count, total, last paid amount and card/check label                          |
| `POST /assistant/chat`       | `{ messages, tz }` → `{ reply }`, or NDJSON events (`Accept: application/x-ndjson`) as it's written. OpenAI with read-only tools. 20/min |
| `POST /assistant/transcribe` | `{ audio (base64), format }` → `{ text }`. Voice question to text; the audio isn't stored. 20/min                                        |
| `GET /health`                | Liveness + Redis check                                                                                                                   |

Server settings (`apps/server/.env.example`): `JWT_SECRET`, `DEMO_EMAIL` / `DEMO_PASSWORD`, `SIMULATE_FAILURES` (latency and ~10% retryable `503`s, on by default), `DAILY_GOAL_CENTS`, `REDIS_URL`, and for the assistant `OPENAI_API_KEY` (without it the assistant answers "not set up"), `OPENAI_MODEL` (default `gpt-4.1-mini`), `OPENAI_TRANSCRIBE_MODEL` (default `gpt-4o-mini-transcribe`).

## Repository layout

```
apps/mobile      Expo app: src/app (screens, expo-router), src/ui (components), src/lib (API, OCR, logic + tests)
apps/server      Fastify API: routes, services (idempotency, gateway, repository), seed script, API tests
packages/shared  Zod schemas and validation shared by app and server (consumed as TypeScript source)
```

## Known limitations

- One demo technician; no user management.
- The payment gateway is simulated: there is no processor, refunds or settlement.
- Check scanning depends on how well ML Kit reads the MICR font on a given check. Every field is validated, so a bad read means a rescan, never a wrong payment.
- Android only. The code is cross-platform, but iOS was not built or tested.
- The assistant needs an OpenAI key on the server, and its answers are AI-written: the numbers come from tools over the real data, but the wording can still be wrong. The conversation isn't saved.
