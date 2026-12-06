/**
 * The API base URL. Defaults to the live Railway server; for local development set
 * EXPO_PUBLIC_API_URL in apps/mobile/.env (e.g. http://192.168.1.20:3000).
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ?? 'https://server-production-fff77638.up.railway.app'
).replace(/\/$/, '');

export const REQUEST_TIMEOUT_MS = 15_000;
