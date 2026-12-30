import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { queryClient } from '@/lib/queryClient';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { fetchProfile } from '@/services/authService';
import { QUERY_KEYS, registerPushToken } from '@/services/syncService';
import { uploadQueue } from '@/services/uploadQueue';
import type { Profile } from '@/types/domain';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  configured: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  profile: null,
  loading: true,
  configured: false,
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    uploadQueue.setOnJobCompleted((recipeId) => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipeDetail(recipeId) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
    });
  }, []);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        const p = await fetchProfile(data.session.user.id);
        if (mounted) setProfile(p);
        void registerPushToken(data.session.user.id);
        void uploadQueue.resumePendingUploads();
      }
      if (mounted) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        const p = await fetchProfile(nextSession.user.id);
        setProfile(p);
        void registerPushToken(nextSession.user.id);
        void uploadQueue.resumePendingUploads();
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [configured]);

  async function refreshProfile() {
    if (session?.user) {
      setProfile(await fetchProfile(session.user.id));
    }
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, configured, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
