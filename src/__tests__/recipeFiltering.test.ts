import { describe, expect, it } from 'vitest';
import { filterRecipes, uniqueTagNames } from '@/services/recipeFilter';
import type { RecipeSummary } from '@/types/domain';

const makeRecipe = (overrides: Partial<RecipeSummary>): RecipeSummary => ({
  id: 'r1',
  owner_id: 'mom',
  owner_name: 'Mom',
  title: 'Sambar',
  description: 'Classic drumstick sambar',
  diet: 'veg',
  servings: 4,
  prep_minutes: 15,
  cook_minutes: 25,
  is_private: false,
  edit_locked: false,
  copied_from_id: null,
  copied_from_author: null,
  cover_media_id: null,
  version: 1,
  last_edited_by: 'mom',
  last_edited_by_name: 'Mom',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  tags: [],
  section_text: '',
  group_ids: [],
  group_names: [],
  can_edit: false,
  ...overrides,
});

const fixtures: RecipeSummary[] = [
  makeRecipe({
    id: 'r1',
    owner_id: 'mom',
    title: 'Drumstick Sambar',
    diet: 'veg',
    tags: [{ id: 't1', owner_id: 'mom', name: 'Curry', color: '#C85A32', is_default: true }],
    group_ids: ['g-fam', 'g-veg'],
    updated_at: '2026-12-03T00:00:00Z',
  }),
  makeRecipe({
    id: 'r2',
    owner_id: 'aunt',
    owner_name: 'Aunt',
    title: 'Mysore Pak',
    diet: 'veg',
    tags: [
      { id: 't2', owner_id: 'aunt', name: 'sweet', color: '#BE185D', is_default: true },
      { id: 't3', owner_id: 'aunt', name: 'Festive', color: '#6D28D9', is_default: false },
    ],
    group_ids: ['g-fam'],
    updated_at: '2026-12-04T00:00:00Z',
  }),
  makeRecipe({
    id: 'r3',
    owner_id: 'mom',
    title: 'Egg Curry',
    diet: 'egg',
    tags: [
      { id: 't4', owner_id: 'mom', name: 'curry', color: '#C85A32', is_default: true },
      { id: 't5', owner_id: 'mom', name: 'Gravy', color: '#B45309', is_default: true },
    ],
    group_ids: ['g-fam'],
    updated_at: '2026-12-05T00:00:00Z',
  }),
];

describe('filterRecipes', () => {
  it('separates mine vs shared recipes and matches tag names case-insensitively across owners', () => {
    const shared = filterRecipes(fixtures, {
      currentUserId: 'dad',
      scope: 'shared',
      diets: [],
      tagNames: ['CURRY', 'Sweet'],
      tagMatchMode: 'any',
      search: '',
    });
    expect(shared.map((r) => r.id)).toEqual(['r3', 'r2', 'r1']);

    const sharedAll = filterRecipes(fixtures, {
      currentUserId: 'dad',
      scope: 'shared',
      diets: [],
      tagNames: ['curry', 'gravy'],
      tagMatchMode: 'all',
      search: '',
    });
    expect(sharedAll.map((r) => r.id)).toEqual(['r3']);
  });

  it('filters by diet, group, and search text', () => {
    const result = filterRecipes(fixtures, {
      currentUserId: 'dad',
      scope: 'shared',
      diets: ['veg'],
      tagNames: [],
      tagMatchMode: 'any',
      search: 'drumstick',
      groupId: 'g-veg',
    });
    expect(result.map((r) => r.id)).toEqual(['r1']);
  });

  it('deduplicates tag names case-insensitively', () => {
    expect(uniqueTagNames(fixtures)).toEqual(['Curry', 'Festive', 'Gravy', 'sweet']);
  });
});

import { uniqueCategories } from '@/services/recipeFilter';
import { hexToHsl, hslToHex, isValidHexColor, normalizeHexColor } from '@/lib/colorUtils';
import { formatDietLabel, formatTagLabel } from '@/types/domain';

describe('categories, diet emojis, and custom color utilities', () => {
  it('merges extra categories with recipe tags and preserves emojis', () => {
    const cats = uniqueCategories(fixtures, [
      { id: 'u1', owner_id: 'dad', name: 'Curry', color: '#C85A32', emoji: '🍛', is_default: true },
      { id: 'u2', owner_id: 'dad', name: 'Breakfast', color: '#0EA5E9', emoji: '🥞', is_default: false },
    ]);
    expect(cats).toEqual([
      { name: 'Breakfast', color: '#0EA5E9', emoji: '🥞' },
      { name: 'Curry', color: '#C85A32', emoji: '🍛' },
      { name: 'Festive', color: '#6D28D9', emoji: null },
      { name: 'Gravy', color: '#B45309', emoji: null },
      { name: 'sweet', color: '#BE185D', emoji: null },
    ]);
  });

  it('formats diet and category labels with emojis', () => {
    expect(formatDietLabel('veg')).toBe('🥬 Veg');
    expect(formatDietLabel('egg')).toBe('🥚 Egg');
    expect(formatDietLabel('non_veg')).toBe('🍗 Non-Veg');
    expect(formatTagLabel({ name: 'Curry', emoji: '🍛' })).toBe('🍛 Curry');
    expect(formatTagLabel({ name: 'Custom', emoji: null })).toBe('Custom');
  });

  it('converts and validates custom HSL and hex colors cleanly', () => {
    expect(isValidHexColor('#0EA5E9')).toBe(true);
    expect(isValidHexColor('#FFF')).toBe(false);
    expect(normalizeHexColor('abc')).toBe('#AABBCC');

    const hex = hslToHex(200, 80, 50);
    expect(isValidHexColor(hex)).toBe(true);
    const hsl = hexToHsl(hex);
    expect(Math.abs(hsl.h - 200)).toBeLessThanOrEqual(2);
    expect(Math.abs(hsl.s - 80)).toBeLessThanOrEqual(2);
    expect(Math.abs(hsl.l - 50)).toBeLessThanOrEqual(2);
  });
});
