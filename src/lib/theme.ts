import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import {
  getThemeModePref,
  setThemeModePref,
  type ThemeModePreference,
} from '@/lib/storage';

export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  text: string;
  textMuted: string;
  border: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  warning: string;
  warningSoft: string;
  overlay: string;
}

export const lightColors: ThemeColors = {
  bg: '#FFF8F1',
  surface: '#FFFFFF',
  surfaceAlt: '#F5E9DC',
  primary: '#C85A32',
  primaryDark: '#A34321',
  primarySoft: '#FBE8E0',
  text: '#2C1E16',
  textMuted: '#6E5A4F',
  border: '#E8D6C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  info: '#1D4ED8',
  infoSoft: '#DBEAFE',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  overlay: 'rgba(20, 14, 10, 0.48)',
};

export const darkColors: ThemeColors = {
  bg: '#14110F',
  surface: '#1F1A17',
  surfaceAlt: '#2B2420',
  primary: '#E06D44',
  primaryDark: '#F59A78',
  primarySoft: '#3A231A',
  text: '#F7EFE8',
  textMuted: '#B29F92',
  border: '#382E28',
  danger: '#F87171',
  dangerSoft: '#3B1B1B',
  info: '#60A5FA',
  infoSoft: '#1B2A44',
  warning: '#FBBF24',
  warningSoft: '#3A2C12',
  overlay: 'rgba(0, 0, 0, 0.68)',
};

interface ThemeContextValue {
  mode: ThemeModePreference;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (mode: ThemeModePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  isDark: false,
  colors: lightColors,
  setMode: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeModePreference>(() => getThemeModePref());

  const isDark =
    mode === 'dark' || (mode === 'system' && systemScheme === 'dark');

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      isDark,
      colors: isDark ? darkColors : lightColors,
      setMode: (next) => {
        setModeState(next);
        setThemeModePref(next);
      },
    }),
    [mode, isDark],
  );

  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function withAlpha(hex: string, alphaHex: string): string {
  const clean = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return `${clean}${alphaHex}`;
  }
  return clean;
}
