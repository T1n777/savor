import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { isGoogleCancelError, signInWithGoogle } from '@/services/authService';
import { M3HeroCard } from '@/components/M3Primitives';
import { useTheme, type ThemeColors } from '@/lib/theme';

export default function SignInScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { configured } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      if (!isGoogleCancelError(err)) {
        setError(err instanceof Error ? err.message : 'Sign-in failed');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <M3HeroCard style={styles.heroCard}>
        <View style={styles.iconSquircle}>
          <Image
            source={require('../../assets/logo-mark.png')}
            style={styles.logoMark}
            contentFit="contain"
          />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={styles.eyebrow}>FAMILY COOKBOOK</Text>
          <Text style={styles.title}>Savor</Text>
          <Text style={styles.subtitle}>
            Sign in with Google to save recipes, upload cooking videos, and sync with your groups.
          </Text>
        </View>

        {configured ? (
          <Pressable
            style={[styles.googleBtn, busy && styles.disabled]}
            onPress={() => void handleGoogleSignIn()}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="logo-google" size={19} color="#FFFFFF" />
                <Text style={styles.googleBtnText}>Continue with Google</Text>
              </>
            )}
          </Pressable>
        ) : null}
      </M3HeroCard>

      {!configured ? (
        <View style={styles.setupCard}>
          <Text style={styles.setupTitle}>Setup Needed</Text>
          <Text style={styles.setupText}>
            Copy <Text style={styles.mono}>.env.example</Text> to{' '}
            <Text style={styles.mono}>.env</Text> and add your Supabase URL, anon key,
            and Google Web Client ID. See <Text style={styles.mono}>docs/SETUP.md</Text>.
          </Text>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
      paddingHorizontal: 20,
      justifyContent: 'center',
      gap: 18,
    },
    heroCard: {
      padding: 26,
      gap: 20,
    },
    iconSquircle: {
      width: 68,
      height: 68,
      borderRadius: 22,
      backgroundColor: '#C75C32',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 12,
    },
    logoMark: {
      width: 44,
      height: 44,
    },
    eyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.2,
      color: colors.heroMuted,
    },
    title: {
      fontSize: 38,
      fontWeight: '800',
      letterSpacing: -1,
      color: colors.heroText,
    },
    subtitle: {
      fontSize: 15,
      fontStyle: 'italic',
      color: colors.heroMuted,
      lineHeight: 22,
    },
    googleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: '#141418',
      paddingVertical: 16,
      borderRadius: 999,
    },
    disabled: {
      opacity: 0.65,
    },
    googleBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
    setupCard: {
      backgroundColor: colors.warningSoft,
      borderRadius: 24,
      padding: 18,
      gap: 6,
    },
    setupTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    setupText: {
      fontSize: 13,
      color: colors.text,
      lineHeight: 20,
    },
    mono: {
      fontFamily: 'monospace',
      fontWeight: '700',
    },
    error: {
      color: colors.danger,
      textAlign: 'center',
      fontSize: 13,
      fontWeight: '600',
    },
  });
