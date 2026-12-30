import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { isGoogleCancelError, signInWithGoogle } from '@/services/authService';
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
      <View style={styles.hero}>
        <View style={styles.iconCircle}>
          <Ionicons name="restaurant" size={44} color={colors.primary} />
        </View>
        <Text style={styles.title}>Savor</Text>
        <Text style={styles.subtitle}>
          Sign in with Google to access and sync your recipes.
        </Text>
      </View>

      {!configured ? (
        <View style={styles.setupCard}>
          <Text style={styles.setupTitle}>Setup Needed</Text>
          <Text style={styles.setupText}>
            Copy <Text style={styles.mono}>.env.example</Text> to{' '}
            <Text style={styles.mono}>.env</Text> and add your Supabase URL, anon key,
            and Google Web Client ID. See <Text style={styles.mono}>docs/SETUP.md</Text>.
          </Text>
        </View>
      ) : (
        <Pressable
          style={[styles.googleBtn, busy && styles.disabled]}
          onPress={() => void handleGoogleSignIn()}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="logo-google" size={20} color="#FFFFFF" />
              <Text style={styles.googleBtnText}>Continue with Google</Text>
            </>
          )}
        </Pressable>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
      paddingHorizontal: 28,
      justifyContent: 'center',
      gap: 28,
    },
    hero: {
      alignItems: 'center',
      gap: 12,
    },
    iconCircle: {
      width: 90,
      height: 90,
      borderRadius: 45,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    title: {
      fontSize: 30,
      fontWeight: '800',
      color: colors.text,
    },
    subtitle: {
      fontSize: 15,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 22,
    },
    googleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: colors.primary,
      paddingVertical: 15,
      borderRadius: 14,
    },
    disabled: {
      opacity: 0.65,
    },
    googleBtnText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '700',
    },
    setupCard: {
      backgroundColor: colors.warningSoft,
      borderColor: colors.warning,
      borderWidth: 1,
      borderRadius: 14,
      padding: 16,
      gap: 6,
    },
    setupTitle: {
      fontSize: 15,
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
    },
  });
