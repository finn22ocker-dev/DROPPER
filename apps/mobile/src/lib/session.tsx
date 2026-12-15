import { createApiClient, type ApiClient, type Me } from '@dropindex/shared';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { API_URL } from './config';
import { registerForPush } from './push';
import { tokenStore } from './token-store';

type Kind = 'favorites' | 'follows' | 'reminders';
interface Session {
  api: ApiClient;
  me: Me | null;
  ready: boolean;
  state: Record<Kind, Set<string>>;
  login: (email: string, password: string, mode: 'login' | 'signup') => Promise<void>;
  logout: () => Promise<void>;
  toggle: (kind: Kind, id: string) => Promise<void>;
  refresh: () => Promise<void>;
  pushStatus: string | null;
  enablePush: () => Promise<void>;
}

const empty = (): Record<Kind, Set<string>> => ({ favorites: new Set(), follows: new Set(), reminders: new Set() });
const Ctx = createContext<Session | null>(null);
// Token außerhalb des Renderings halten (wird nur in Event-Handlern und Effekten gelesen).
const token: { current: string | null } = { current: null };
const api = createApiClient({ baseUrl: API_URL, getToken: () => token.current });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState(empty);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!token.current) { setMe(null); setState(empty()); return; }
    try {
      const [m, s] = await Promise.all([api.me(), api.state()]);
      setMe(m);
      setState({ favorites: new Set(s.favorites), follows: new Set(s.follows), reminders: new Set(s.reminders) });
    } catch (e) {
      if ((e as { status?: number }).status === 401) { token.current = null; await tokenStore.set(null); setMe(null); setState(empty()); }
    }
  }, []);

  useEffect(() => {
    (async () => {
      token.current = await tokenStore.get();
      await refresh();
      setReady(true);
    })();
  }, [refresh]);

  const enablePush = useCallback(async () => {
    const r = await registerForPush();
    if (r.token && token.current) await api.registerPushToken(r.token, r.platform).catch(() => undefined);
    setPushStatus(r.message);
  }, []);

  const login = useCallback(async (email: string, password: string, mode: 'login' | 'signup') => {
    const res = mode === 'login' ? await api.login(email, password) : await api.signup(email, password);
    token.current = res.access_token;
    await tokenStore.set(res.access_token);
    await refresh();
    void enablePush();
  }, [refresh, enablePush]);

  const logout = useCallback(async () => {
    token.current = null;
    await tokenStore.set(null);
    setMe(null); setState(empty());
  }, []);

  const toggle = useCallback(async (kind: Kind, id: string) => {
    if (!token.current) { router.push('/login'); return; }
    const on = !state[kind].has(id);
    const next = (s: Record<Kind, Set<string>>, v: boolean) => {
      const set = new Set(s[kind]); if (v) set.add(id); else set.delete(id);
      return { ...s, [kind]: set };
    };
    setState((s) => next(s, on)); // optimistisch
    try {
      if (kind === 'favorites') await api.setFavorite(id, on);
      else if (kind === 'follows') await api.setFollow(id, on);
      else await api.setReminder(id, on);
      if (on && kind === 'reminders') void enablePush();
    } catch {
      setState((s) => next(s, !on));
    }
  }, [state, enablePush]);

  const value = useMemo(() => ({ api, me, ready, state, login, logout, toggle, refresh, pushStatus, enablePush }),
    [me, ready, state, login, logout, toggle, refresh, pushStatus, enablePush]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('SessionProvider fehlt');
  return s;
}
