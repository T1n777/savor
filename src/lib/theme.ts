import type { Diet } from '@/types/domain';

export const colors = {
  bg: '#FFF8F1',
  surface: '#FFFFFF',
  surfaceAlt: '#F7ECE1',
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
  dietVeg: '#15803D',
  dietVegBg: '#DCFCE7',
  dietEgg: '#B45309',
  dietEggBg: '#FEF3C7',
  dietNonVeg: '#B91C1C',
  dietNonVegBg: '#FEE2E2',
} as const;

export function getDietPalette(diet: Diet): { fg: string; bg: string } {
  if (diet === 'veg') return { fg: colors.dietVeg, bg: colors.dietVegBg };
  if (diet === 'egg') return { fg: colors.dietEgg, bg: colors.dietEggBg };
  return { fg: colors.dietNonVeg, bg: colors.dietNonVegBg };
}
