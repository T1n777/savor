import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme, type ViewStyle } from 'react-native';
import {
  getThemeAccentPref,
  getThemeModePref,
  setThemeAccentPref,
  setThemeModePref,
  type ThemeAccentPreference,
  type ThemeModePreference,
} from '@/lib/storage';

export interface ThemeColors {
  bg: string;
  surfaceLow: string;
  surface: string;
  surfaceAlt: string;
  surfaceHighest: string;
  heroBg: string;
  heroBlob: string;
  heroText: string;
  heroMuted: string;
  primary: string;
  onPrimary: string;
  primaryDark: string;
  primarySoft: string;
  onPrimarySoft: string;
  text: string;
  textMuted: string;
  border: string;
  danger: string;
  dangerSoft: string;
  dangerContainer: string;
  onDangerContainer: string;
  info: string;
  infoSoft: string;
  warning: string;
  warningSoft: string;
  overlay: string;
}

interface AccentSeed {
  dark: Pick<
    ThemeColors,
    | 'primary'
    | 'onPrimary'
    | 'primaryDark'
    | 'primarySoft'
    | 'onPrimarySoft'
    | 'heroBg'
    | 'heroBlob'
    | 'heroText'
    | 'heroMuted'
  >;
  light: Pick<
    ThemeColors,
    | 'primary'
    | 'onPrimary'
    | 'primaryDark'
    | 'primarySoft'
    | 'onPrimarySoft'
    | 'heroBg'
    | 'heroBlob'
    | 'heroText'
    | 'heroMuted'
  >;
  swatch: string;
  label: string;
}

export const ACCENT_SEEDS: Record<ThemeAccentPreference, AccentSeed> = {
  monochrome: {
    label: 'Monochrome',
    swatch: '#E4E3E8',
    dark: {
      primary: '#F3F2F7',
      onPrimary: '#111114',
      primaryDark: '#F3F2F7',
      primarySoft: '#2E2E35',
      onPrimarySoft: '#F3F2F7',
      heroBg: '#DBDCE2',
      heroBlob: 'rgba(0, 0, 0, 0.08)',
      heroText: '#111114',
      heroMuted: '#3B3B44',
    },
    light: {
      primary: '#18181C',
      onPrimary: '#FFFFFF',
      primaryDark: '#18181C',
      primarySoft: '#E2E2EA',
      onPrimarySoft: '#141418',
      heroBg: '#E4E4EC',
      heroBlob: 'rgba(255, 255, 255, 0.55)',
      heroText: '#111114',
      heroMuted: '#454550',
    },
  },
  terracotta: {
    label: 'Terracotta',
    swatch: '#E68A6A',
    dark: {
      primary: '#FFB59B',
      onPrimary: '#4C1603',
      primaryDark: '#FFC7B3',
      primarySoft: '#3B231B',
      onPrimarySoft: '#FFDBCF',
      heroBg: '#EDD3C9',
      heroBlob: 'rgba(92, 34, 14, 0.10)',
      heroText: '#26110A',
      heroMuted: '#583B31',
    },
    light: {
      primary: '#9A3F1E',
      onPrimary: '#FFFFFF',
      primaryDark: '#7C2E11',
      primarySoft: '#FFDBCF',
      onPrimarySoft: '#360F00',
      heroBg: '#F6E0D7',
      heroBlob: 'rgba(255, 255, 255, 0.55)',
      heroText: '#26110A',
      heroMuted: '#5E4035',
    },
  },
  sage: {
    label: 'Sage',
    swatch: '#8EC99E',
    dark: {
      primary: '#A8D5B3',
      onPrimary: '#0E381D',
      primaryDark: '#C3E8CC',
      primarySoft: '#1E3324',
      onPrimarySoft: '#C4F0CE',
      heroBg: '#D1E5D5',
      heroBlob: 'rgba(15, 58, 29, 0.10)',
      heroText: '#0F2215',
      heroMuted: '#354F3D',
    },
    light: {
      primary: '#2B6A3E',
      onPrimary: '#FFFFFF',
      primaryDark: '#1D522D',
      primarySoft: '#C4F0CE',
      onPrimarySoft: '#07210E',
      heroBg: '#DCEEE0',
      heroBlob: 'rgba(255, 255, 255, 0.55)',
      heroText: '#0F2215',
      heroMuted: '#395441',
    },
  },
  lavender: {
    label: 'Lavender',
    swatch: '#C4B5FD',
    dark: {
      primary: '#D0BCFF',
      onPrimary: '#331E5C',
      primaryDark: '#E2D6FF',
      primarySoft: '#2E2542',
      onPrimarySoft: '#EADDFF',
      heroBg: '#DFD7F2',
      heroBlob: 'rgba(48, 26, 94, 0.10)',
      heroText: '#1C1330',
      heroMuted: '#4A3E63',
    },
    light: {
      primary: '#5B4393',
      onPrimary: '#FFFFFF',
      primaryDark: '#452E7A',
      primarySoft: '#EADDFF',
      onPrimarySoft: '#1F0B4B',
      heroBg: '#EAE3F8',
      heroBlob: 'rgba(255, 255, 255, 0.55)',
      heroText: '#1C1330',
      heroMuted: '#4E4368',
    },
  },
};

function buildThemeColors(
  isDark: boolean,
  accent: ThemeAccentPreference,
): ThemeColors {
  const seed = ACCENT_SEEDS[accent] ?? ACCENT_SEEDS.monochrome;
  if (isDark) {
    return {
      bg: '#0E0E10',
      surfaceLow: '#151518',
      surface: '#1C1C20',
      surfaceAlt: '#26262C',
      surfaceHighest: '#33333B',
      ...seed.dark,
      text: '#F4F3F7',
      textMuted: '#9F9FA9',
      border: '#2E2E36',
      danger: '#FFB4AB',
      dangerSoft: '#3B1816',
      dangerContainer: '#8E201B',
      onDangerContainer: '#FFFFFF',
      info: '#A8C7FA',
      infoSoft: '#1B283D',
      warning: '#F7BE6D',
      warningSoft: '#362812',
      overlay: 'rgba(0, 0, 0, 0.72)',
    };
  }

  return {
    bg: '#F6F6F9',
    surfaceLow: '#EEEEF3',
    surface: '#FFFFFF',
    surfaceAlt: '#E6E6EE',
    surfaceHighest: '#DADAE4',
    ...seed.light,
    text: '#141418',
    textMuted: '#5E5E6A',
    border: '#DADAE4',
    danger: '#B3261E',
    dangerSoft: '#F9DEDC',
    dangerContainer: '#9E231D',
    onDangerContainer: '#FFFFFF',
    info: '#1B57B8',
    infoSoft: '#DCE7FC',
    warning: '#9C5700',
    warningSoft: '#FDE8C8',
    overlay: 'rgba(15, 15, 20, 0.46)',
  };
}

export const lightColors: ThemeColors = buildThemeColors(false, 'monochrome');
export const darkColors: ThemeColors = buildThemeColors(true, 'monochrome');

interface ThemeContextValue {
  mode: ThemeModePreference;
  accent: ThemeAccentPreference;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (mode: ThemeModePreference) => void;
  setAccent: (accent: ThemeAccentPreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  accent: 'monochrome',
  isDark: true,
  colors: darkColors,
  setMode: () => {},
  setAccent: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeModePreference>(() =>
    getThemeModePref(),
  );
  const [accent, setAccentState] = useState<ThemeAccentPreference>(() =>
    getThemeAccentPref(),
  );

  const isDark =
    mode === 'dark' || (mode === 'system' && systemScheme === 'dark');

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      accent,
      isDark,
      colors: buildThemeColors(isDark, accent),
      setMode: (next) => {
        setModeState(next);
        setThemeModePref(next);
      },
      setAccent: (next) => {
        setAccentState(next);
        setThemeAccentPref(next);
      },
    }),
    [mode, accent, isDark],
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

/**
 * Android 16 / Material 3 Expressive connected-group border radii
 * (matches `dev.ii.tools` stacked list tiles: 26px outer corners, 6px inner seams).
 */
export function getM3GroupRadius(
  index: number,
  total: number,
  outer = 26,
  inner = 6,
): Pick<
  ViewStyle,
  | 'borderTopLeftRadius'
  | 'borderTopRightRadius'
  | 'borderBottomLeftRadius'
  | 'borderBottomRightRadius'
> {
  if (total <= 1) {
    return {
      borderTopLeftRadius: outer,
      borderTopRightRadius: outer,
      borderBottomLeftRadius: outer,
      borderBottomRightRadius: outer,
    };
  }
  if (index === 0) {
    return {
      borderTopLeftRadius: outer,
      borderTopRightRadius: outer,
      borderBottomLeftRadius: inner,
      borderBottomRightRadius: inner,
    };
  }
  if (index === total - 1) {
    return {
      borderTopLeftRadius: inner,
      borderTopRightRadius: inner,
      borderBottomLeftRadius: outer,
      borderBottomRightRadius: outer,
    };
  }
  return {
    borderTopLeftRadius: inner,
    borderTopRightRadius: inner,
    borderBottomLeftRadius: inner,
    borderBottomRightRadius: inner,
  };
}
