import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Stored in the device keychain / keystore, not AsyncStorage (DECISIONS M5). */
const KEY = 'workiz.session';

/** SecureStore has no web implementation; the web build is only a dev preview. */
const store =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
        setItemAsync: async (k: string, v: string) => globalThis.localStorage?.setItem(k, v),
        deleteItemAsync: async (k: string) => globalThis.localStorage?.removeItem(k),
      }
    : SecureStore;

export interface Session {
  token: string;
  expiresAt: string;
  email: string;
}

export async function loadSession(): Promise<Session | null> {
  try {
    const raw = await store.getItemAsync(KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    // Treat a token that expires within a minute as already expired.
    if (Date.parse(session.expiresAt) - Date.now() < 60_000) {
      await clearSession();
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function saveSession(session: Session): Promise<void> {
  await store.setItemAsync(KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  await store.deleteItemAsync(KEY);
}
