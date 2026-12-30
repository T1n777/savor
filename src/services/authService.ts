import { Platform } from 'react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { clearPersistedCache } from '@/lib/queryClient';
import {
  GOOGLE_WEB_CLIENT_ID,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import type { Profile } from '@/types/domain';

let googleConfigured = false;

export function ensureGoogleConfigured(): void {
  if (googleConfigured || !GOOGLE_WEB_CLIENT_ID) return;
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
  });
  googleConfigured = true;
}

export async function signInWithGoogle(): Promise<Profile> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase is not configured yet. Add EXPO_PUBLIC_* keys to .env.');
  }
  if (!GOOGLE_WEB_CLIENT_ID) {
    throw new Error('Missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env.');
  }

  ensureGoogleConfigured();
  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }

  const response = await GoogleSignin.signIn();
  if (response.type !== 'success') {
    throw new Error('Sign-in was cancelled.');
  }

  const idToken = response.data.idToken;
  if (!idToken) {
    throw new Error('Google Sign-In did not return an ID token.');
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
  });
  if (error || !data.user) {
    throw new Error(error?.message || 'Supabase sign-in failed.');
  }

  return await fetchProfile(data.user.id);
}

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .eq('id', userId)
    .single();
  if (error || !data) {
    return {
      id: userId,
      display_name: 'Family Member',
      avatar_url: null,
    };
  }
  return data as Profile;
}

export async function signOut(): Promise<void> {
  try {
    ensureGoogleConfigured();
    if (GoogleSignin.hasPreviousSignIn()) {
      await GoogleSignin.signOut();
    }
  } catch {
    // Ignore native Google sign-out errors when clearing local session.
  }
  await supabase.auth.signOut();
  clearPersistedCache();
}

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_account');
  if (error) {
    throw new Error(error.message);
  }
  await signOut();
}

export function isGoogleCancelError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === statusCodes.SIGN_IN_CANCELLED;
}
