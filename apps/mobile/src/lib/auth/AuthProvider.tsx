import { useQueryClient } from '@tanstack/react-query';
import type { LoginRequest, LoginResponse } from '@workiz/shared';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, setUnauthorizedListener } from '../api/client';
import { clearSession, loadSession, saveSession, type Session } from './session-store';

type AuthState =
  | { status: 'restoring' }
  | { status: 'signedOut'; reason?: 'expired' }
  | { status: 'signedIn'; session: Session };

interface AuthContextValue {
  state: AuthState;
  signIn: (credentials: LoginRequest) => Promise<void>;
  signOut: (reason?: 'expired') => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'restoring' });

  // Restore the session on launch, so it survives an app restart.
  useEffect(() => {
    void loadSession().then((session) =>
      setState(session ? { status: 'signedIn', session } : { status: 'signedOut' }),
    );
  }, []);

  const signOut = useCallback(
    async (reason?: 'expired') => {
      await clearSession();
      queryClient.clear(); // no data from the previous session stays in memory
      setState({ status: 'signedOut', reason });
    },
    [queryClient],
  );

  useEffect(() => {
    setUnauthorizedListener(() => void signOut('expired'));
    return () => setUnauthorizedListener(null);
  }, [signOut]);

  const signIn = useCallback(async (credentials: LoginRequest) => {
    const res = await apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: credentials,
    });
    const session: Session = {
      token: res.token,
      expiresAt: res.expiresAt,
      email: credentials.email,
    };
    await saveSession(session);
    setState({ status: 'signedIn', session });
  }, []);

  const value = useMemo(() => ({ state, signIn, signOut }), [state, signIn, signOut]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** The current token; only call from screens behind the signed-in guard. */
export function useToken(): string {
  const { state } = useAuth();
  if (state.status !== 'signedIn') throw new Error('Not signed in');
  return state.session.token;
}
