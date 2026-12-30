import type { Diet, RecipeSummary, Tag } from '@/types/domain';

export type LibraryScope = 'mine' | 'shared';
export type TagMatchMode = 'any' | 'all';

export interface CategoryFilterItem {
  name: string;
  color: string;
  emoji: string | null;
}

export interface RecipeFilterOptions {
  currentUserId: string;
  scope: LibraryScope;
  diets: Diet[];
  tagNames: string[]; // case-insensitive category matching across owners
  tagMatchMode: TagMatchMode;
  search: string;
  groupId?: string | null;
  authorId?: string | null;
}

export function filterRecipes(
  recipes: RecipeSummary[],
  opts: RecipeFilterOptions,
): RecipeSummary[] {
  const normalizedSelectedTags = opts.tagNames
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const query = opts.search.trim().toLowerCase();

  return recipes
    .filter((recipe) => {
      if (opts.scope === 'mine') {
        if (recipe.owner_id !== opts.currentUserId) return false;
      } else {
        if (recipe.owner_id === opts.currentUserId) return false;
        if (opts.groupId && !recipe.group_ids.includes(opts.groupId)) {
          return false;
        }
        if (opts.authorId && recipe.owner_id !== opts.authorId) return false;
      }

      if (opts.diets.length > 0 && !opts.diets.includes(recipe.diet)) {
        return false;
      }

      if (normalizedSelectedTags.length > 0) {
        const recipeTagSet = new Set(
          recipe.tags.map((t) => t.name.trim().toLowerCase()),
        );
        if (opts.tagMatchMode === 'all') {
          if (!normalizedSelectedTags.every((t) => recipeTagSet.has(t))) return false;
        } else {
          if (!normalizedSelectedTags.some((t) => recipeTagSet.has(t))) return false;
        }
      }

      if (query) {
        const haystack = [
          recipe.title,
          recipe.description,
          recipe.owner_name,
          recipe.section_text,
          ...recipe.tags.map((t) => t.name),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    })
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function uniqueTagNames(recipes: RecipeSummary[]): string[] {
  const seen = new Map<string, string>();
  for (const r of recipes) {
    for (const t of r.tags) {
      const key = t.name.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.set(key, t.name.trim());
      }
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function uniqueCategories(
  recipes: RecipeSummary[],
  extraTags: Tag[] = [],
): CategoryFilterItem[] {
  const seen = new Map<string, CategoryFilterItem>();

  const register = (tag: { name: string; color?: string; emoji?: string | null }) => {
    const trimmed = tag.name.trim();
    const key = trimmed.toLowerCase();
    if (!key) return;
    const cleanEmoji = tag.emoji?.trim() ? tag.emoji.trim() : null;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, {
        name: trimmed,
        color: tag.color || '#C85A32',
        emoji: cleanEmoji,
      });
    } else if (!existing.emoji && cleanEmoji) {
      seen.set(key, { ...existing, emoji: cleanEmoji });
    }
  };

  for (const t of extraTags) {
    register(t);
  }
  for (const r of recipes) {
    for (const t of r.tags) {
      register(t);
    }
  }

  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}
