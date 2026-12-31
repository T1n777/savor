import { z } from 'zod';
import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';

export const DietSchema = z.enum(['veg', 'egg', 'non_veg']);
export type Diet = z.infer<typeof DietSchema>;

export const ShareModeSchema = z.enum(['all', 'tags', 'manual', 'none']);
export type ShareMode = z.infer<typeof ShareModeSchema>;

export const DietLimitSchema = z.enum(['any', 'veg', 'veg_egg']);
export type DietLimit = z.infer<typeof DietLimitSchema>;

export const ContributionModeSchema = z.enum(['owner_only', 'everyone']);
export type ContributionMode = z.infer<typeof ContributionModeSchema>;

export const SectionKindSchema = z.enum(['ingredients', 'steps', 'text']);
export type SectionKind = z.infer<typeof SectionKindSchema>;

export const DIET_LABELS: Record<Diet, string> = {
  veg: 'Veg',
  egg: 'Egg',
  non_veg: 'Non-Veg',
};

export const DIET_EMOJIS: Record<Diet, string> = {
  veg: '🥬',
  egg: '🥚',
  non_veg: '🍗',
};

export function formatDietLabel(diet: Diet): string {
  return `${DIET_EMOJIS[diet]} ${DIET_LABELS[diet]}`;
}

export function formatTagLabel(tag: { name: string; emoji?: string | null }): string {
  const cleanEmoji = tag.emoji?.trim();
  return cleanEmoji ? `${cleanEmoji} ${tag.name}` : tag.name;
}

export function formatIngredientQuantity(
  item: Pick<IngredientItem, 'qty' | 'unit'>,
): string {
  return [item.qty?.trim(), item.unit?.trim()].filter(Boolean).join(' ');
}

export function formatIngredientLine(item: IngredientItem): string {
  const name = item.name?.trim() ?? '';
  const quantity = formatIngredientQuantity(item);
  const note = item.note?.trim() ?? '';

  const main =
    name && quantity ? `${name} - ${quantity}` : name || quantity;

  if (!main) return note;
  return note ? `${main} (${note})` : main;
}

export const DIET_LIMIT_LABELS: Record<DietLimit, string> = {
  any: 'Any diet',
  veg: 'Veg only',
  veg_egg: 'Veg & Egg',
};

export const SHARE_MODE_LABELS: Record<ShareMode, string> = {
  all: 'All my recipes',
  tags: 'Only selected categories',
  manual: 'Only recipes I pick',
  none: 'Nothing (read-only)',
};

export const DEFAULT_TAG_NAMES = [
  'Curry',
  'Chutney',
  'Palya',
  'Gravy',
  'Dry',
  'Sweet',
] as const;

export const TAG_COLOR_SWATCHES = [
  '#C85A32',
  '#4D7C0F',
  '#15803D',
  '#B45309',
  '#9A3412',
  '#BE185D',
  '#1D4ED8',
  '#6D28D9',
  '#0F766E',
  '#475569',
] as const;

export const CATEGORY_EMOJI_SUGGESTIONS = [
  '🍛',
  '🥣',
  '🥘',
  '🍲',
  '🧆',
  '🍮',
  '🥞',
  '🍳',
  '🥗',
  '🍜',
  '🫓',
  '🍚',
  '🌶️',
  '🍰',
  '🥤',
  '🍪',
  '🥪',
  '🍗',
  '🐟',
  '🥬',
] as const;

export const IngredientItemSchema = z.object({
  qty: z.string(),
  unit: z.string(),
  name: z.string(),
  note: z.string().optional(),
});
export type IngredientItem = z.infer<typeof IngredientItemSchema>;

export const StepItemSchema = z.object({
  text: z.string(),
  media_ids: z.array(z.string()).optional(),
  timer_sec: z.number().int().nonnegative().nullable().optional(),
});
export type StepItem = z.infer<typeof StepItemSchema>;

export const TextItemSchema = z.object({
  text: z.string(),
});
export type TextItem = z.infer<typeof TextItemSchema>;

export type SectionItem = IngredientItem | StepItem | TextItem;

export const RecipeSectionSchema = z.object({
  id: z.string(),
  kind: SectionKindSchema,
  title: z.string().trim().min(1, 'Section title is required'),
  position: z.number().int().nonnegative(),
  items: z.array(z.record(z.string(), z.unknown())),
});

export interface RecipeSection {
  id: string;
  kind: SectionKind;
  title: string;
  position: number;
  items: SectionItem[];
}

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

export interface Tag {
  id: string;
  owner_id: string;
  name: string;
  color: string;
  emoji?: string | null;
  is_default: boolean;
}

export interface RecipeMedia {
  id: string;
  recipe_id: string;
  uploaded_by: string | null;
  type: 'image' | 'video';
  object_key: string;
  thumb_key: string | null;
  status: 'uploading' | 'ready' | 'failed';
  width: number | null;
  height: number | null;
  duration_sec: number | null;
  size_bytes: number | null;
  position: number;
  created_at: string;
}

export interface SignedMediaUrl {
  url: string;
  thumbUrl: string | null;
  expiresAt: string;
}

export interface RecipeSummary {
  id: string;
  owner_id: string;
  owner_name: string;
  title: string;
  description: string;
  diet: Diet;
  servings: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  is_private: boolean;
  edit_locked: boolean;
  copied_from_id: string | null;
  copied_from_author: string | null;
  cover_media_id: string | null;
  version: number;
  last_edited_by: string | null;
  last_edited_by_name: string | null;
  created_at: string;
  updated_at: string;
  tags: Tag[];
  section_text: string;
  group_ids: string[];
  group_names: string[];
  can_edit: boolean;
}

export interface RecipeDetail extends RecipeSummary {
  sections: RecipeSection[];
  media: RecipeMedia[];
}

export interface RecipeRevision {
  id: string;
  recipe_id: string;
  version: number;
  edited_by: string | null;
  edited_by_name: string | null;
  created_at: string;
  snapshot: {
    title: string;
    description: string;
    diet: Diet;
    servings: number | null;
    prep_minutes: number | null;
    cook_minutes: number | null;
    sections: Array<{
      id?: string;
      kind: SectionKind;
      title: string;
      position: number;
      items: SectionItem[];
    }>;
    tag_ids: string[];
  };
}

export interface GroupMemberInfo {
  group_id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  role: 'owner' | 'member';
  share_mode: ShareMode;
  allow_edit: boolean;
  joined_at: string;
  share_tag_ids: string[];
}

export interface GroupSummary {
  id: string;
  owner_id: string;
  owner_name: string;
  name: string;
  diet_limit: DietLimit;
  contributions: ContributionMode;
  member_count: number;
  my_role: 'owner' | 'member';
  my_share_mode: ShareMode;
  my_allow_edit: boolean;
  created_at: string;
}

export interface GroupDetail extends GroupSummary {
  members: GroupMemberInfo[];
  my_share_tag_ids: string[];
  hidden_recipe_ids: string[];
  hidden_recipes: Array<{ recipe_id: string; title: string; owner_name: string }>;
  my_picked_recipe_ids: string[];
}

export interface InvitePreview {
  group_id: string;
  group_name: string;
  owner_name: string;
  diet_limit: DietLimit;
  contributions: ContributionMode;
  already_member: boolean;
}

export interface SaveRecipeInput {
  id?: string;
  title: string;
  description: string;
  diet: Diet;
  servings: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  is_private: boolean;
  edit_locked: boolean;
  sections: RecipeSection[];
  tag_ids: string[];
}

export const RecipeEditorFormSchema = z.object({
  title: z.string().trim().min(1, 'Please enter a recipe title'),
  description: z.string(),
  diet: DietSchema.nullable().refine((v): v is Diet => v !== null, {
    message: 'Please select Veg, Egg, or Non-Veg',
  }),
  servings: z.string(),
  prep_minutes: z.string(),
  cook_minutes: z.string(),
  is_private: z.boolean(),
  edit_locked: z.boolean(),
});

export type RecipeEditorFormValues = z.infer<typeof RecipeEditorFormSchema>;

export function makeLocalId(_prefix = 'sec'): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0');
  const variant = ((8 + Math.floor(Math.random() * 4)) & 0xf).toString(16);
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${variant}${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

export function createDefaultSections(): RecipeSection[] {
  return [
    {
      id: makeLocalId('ing'),
      kind: 'ingredients',
      title: 'Ingredients',
      position: 0,
      items: [{ qty: '', unit: '', name: '', note: '' }],
    },
    {
      id: makeLocalId('stp'),
      kind: 'steps',
      title: 'Process',
      position: 1,
      items: [{ text: '', media_ids: [], timer_sec: null }],
    },
  ];
}

/**
 * Lightweight Zod v4 resolver for react-hook-form (avoids @hookform/resolvers version churn).
 */
export function zodFormResolver<T extends FieldValues>(
  schema: z.ZodType<T>,
): Resolver<T> {
  return async (values) => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      return { values: parsed.data, errors: {} };
    }
    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'root';
      if (!errors[key]) {
        errors[key] = {
          type: issue.code,
          message: issue.message,
        };
      }
    }
    return {
      values: {},
      errors: errors as FieldErrors<T>,
    };
  };
}
