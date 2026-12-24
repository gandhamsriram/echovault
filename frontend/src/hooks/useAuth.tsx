import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, supabase, supabaseConfigError } from '../lib/supabase';
import { fetchUserProfile, upsertUserProfile } from '../services/profileService';
import type { AuthUser } from '../types';
import type { ProfileRow } from '../types/database';

interface AuthActionResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

interface AuthContextValue {
  user: AuthUser;
  authUser: User | null;
  session: Session | null;
  profile: ProfileRow | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isRecoveryMode: boolean;
  configError: string | null;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (fullName: string, email: string, password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  saveProfile: (patch: {
    full_name?: string;
    avatar_url?: string | null;
  }) => Promise<AuthActionResult>;
}

const emptyUser: AuthUser = {
  name: 'Guest',
  email: '',
  role: 'Member',
  avatarInitials: 'EV',
  workspace: 'Personal Vault',
};

const AuthContext = createContext<AuthContextValue | null>(null);

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildDisplayUser(authUser: User | null, profile: ProfileRow | null): AuthUser {
  if (!authUser) return emptyUser;

  const metaName =
    typeof authUser.user_metadata?.full_name === 'string'
      ? authUser.user_metadata.full_name.trim()
      : '';
  const emailPrefix = authUser.email?.split('@')[0]?.replace(/[._-]/g, ' ') ?? '';
  const resolvedName = profile?.full_name?.trim() || metaName || emailPrefix || 'Account';

  return {
    name: resolvedName,
    email: authUser.email ?? '',
    role: 'Account',
    avatarInitials: makeInitials(resolvedName),
    workspace: 'Personal Vault',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(supabase));
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(false);

  const loadProfile = useCallback(async (userId: string) => {
    try {
      const data = await fetchUserProfile(userId);
      setProfile(data);
    } catch {
      // Keep UI usable if the profiles migration has not been applied yet.
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setSession(null);
          setAuthUser(null);
          setProfile(null);
          return;
        }
        const currentSession = data.session ?? null;
        setSession(currentSession);
        setAuthUser(currentSession?.user ?? null);
        if (currentSession?.user) {
          void loadProfile(currentSession.user.id);
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setIsRecoveryMode(false);
        setProfile(null);
      }

      setSession(nextSession ?? null);
      setAuthUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        void loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    try {
      const client = getSupabaseClient();
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return { error: error.message };
      setIsRecoveryMode(false);
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Unable to sign in.' };
    }
  }, []);

  const signUp = useCallback(
    async (fullName: string, email: string, password: string): Promise<AuthActionResult> => {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/login`,
          },
        });

        if (error) return { error: error.message };

        // Supabase returns an empty identities array for duplicate emails when confirmation is enabled.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return { error: 'An account with this email already exists.' };
        }

        const requiresEmailConfirmation = !data.session;
        return { error: null, requiresEmailConfirmation };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Unable to create account.' };
      }
    },
    [],
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const client = getSupabaseClient();
      const { error } = await client.auth.signOut();
      if (error) return { error: error.message };
      setSession(null);
      setAuthUser(null);
      setProfile(null);
      setIsRecoveryMode(false);
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Unable to sign out.' };
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    try {
      const client = getSupabaseClient();
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) return { error: error.message };
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Unable to send reset email.' };
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthActionResult> => {
    try {
      const client = getSupabaseClient();
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) return { error: error.message };
      setIsRecoveryMode(false);
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Unable to update password.' };
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!authUser) return;
    await loadProfile(authUser.id);
  }, [authUser, loadProfile]);

  const saveProfile = useCallback(
    async (patch: { full_name?: string; avatar_url?: string | null }): Promise<AuthActionResult> => {
      if (!authUser) return { error: 'You must be signed in to update your profile.' };
      try {
        const updated = await upsertUserProfile(authUser.id, {
          full_name: patch.full_name?.trim() || null,
          avatar_url: patch.avatar_url === undefined ? profile?.avatar_url ?? null : patch.avatar_url,
        });
        setProfile(updated);
        return { error: null };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Unable to save profile.' };
      }
    },
    [authUser, profile?.avatar_url],
  );

  const user = useMemo(() => buildDisplayUser(authUser, profile), [authUser, profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authUser,
      session,
      profile,
      isAuthenticated: Boolean(session && authUser),
      isLoading,
      isRecoveryMode,
      configError: supabaseConfigError,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      refreshProfile,
      saveProfile,
    }),
    [
      user,
      authUser,
      session,
      profile,
      isLoading,
      isRecoveryMode,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      refreshProfile,
      saveProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
