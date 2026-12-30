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
