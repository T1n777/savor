import {
  makeLocalId,
  type IngredientItem,
  type RecipeSection,
  type SectionItem,
  type SectionKind,
  type StepItem,
  type TextItem,
} from '@/types/domain';

export type SectionAction =
  | { type: 'replaceAll'; sections: RecipeSection[] }
  | { type: 'addSection'; kind: SectionKind; title: string; id?: string }
  | { type: 'renameSection'; sectionId: string; title: string }
  | { type: 'removeSection'; sectionId: string }
  | { type: 'moveSection'; sectionId: string; direction: 'up' | 'down' }
  | { type: 'addItem'; sectionId: string }
  | { type: 'updateItem'; sectionId: string; itemIndex: number; patch: Partial<IngredientItem & StepItem & TextItem> }
  | { type: 'removeItem'; sectionId: string; itemIndex: number }
  | { type: 'moveItem'; sectionId: string; itemIndex: number; direction: 'up' | 'down' }
  | { type: 'toggleStepMedia'; sectionId: string; itemIndex: number; mediaId: string };

function reindex(sections: RecipeSection[]): RecipeSection[] {
  return sections.map((section, idx) => ({ ...section, position: idx }));
}

export function createEmptyItem(kind: SectionKind): SectionItem {
  if (kind === 'ingredients') {
    return { qty: '', unit: '', name: '', note: '' };
  }
  if (kind === 'steps') {
    return { text: '', media_ids: [], timer_sec: null };
  }
  return { text: '' };
}

export function sectionReducer(
  state: RecipeSection[],
  action: SectionAction,
): RecipeSection[] {
  switch (action.type) {
    case 'replaceAll':
      return reindex([...action.sections].sort((a, b) => a.position - b.position));

    case 'addSection': {
      const trimmed = action.title.trim() || (
        action.kind === 'ingredients'
          ? 'Ingredients'
          : action.kind === 'steps'
            ? 'Process'
            : 'Notes'
      );
      return reindex([
        ...state,
        {
          id: action.id ?? makeLocalId('sec'),
          kind: action.kind,
          title: trimmed,
          position: state.length,
          items: [createEmptyItem(action.kind)],
        },
      ]);
    }

    case 'renameSection':
      return state.map((sec) =>
        sec.id === action.sectionId ? { ...sec, title: action.title } : sec,
      );

    case 'removeSection':
      return reindex(state.filter((sec) => sec.id !== action.sectionId));

    case 'moveSection': {
      const idx = state.findIndex((s) => s.id === action.sectionId);
      if (idx === -1) return state;
      const targetIdx = action.direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.length) return state;
      const next = [...state];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return reindex(next);
    }

    case 'addItem':
      return state.map((sec) =>
        sec.id === action.sectionId
          ? { ...sec, items: [...sec.items, createEmptyItem(sec.kind)] }
          : sec,
      );

    case 'updateItem':
      return state.map((sec) => {
        if (sec.id !== action.sectionId) return sec;
        const nextItems = sec.items.map((item, idx) =>
          idx === action.itemIndex ? ({ ...item, ...action.patch } as SectionItem) : item,
        );
        return { ...sec, items: nextItems };
      });

    case 'removeItem':
      return state.map((sec) => {
        if (sec.id !== action.sectionId) return sec;
        const filtered = sec.items.filter((_, idx) => idx !== action.itemIndex);
        return { ...sec, items: filtered.length > 0 ? filtered : [createEmptyItem(sec.kind)] };
      });

    case 'moveItem':
      return state.map((sec) => {
        if (sec.id !== action.sectionId) return sec;
        const targetIdx = action.direction === 'up' ? action.itemIndex - 1 : action.itemIndex + 1;
        if (targetIdx < 0 || targetIdx >= sec.items.length) return sec;
        const nextItems = [...sec.items];
        const [moved] = nextItems.splice(action.itemIndex, 1);
        nextItems.splice(targetIdx, 0, moved);
        return { ...sec, items: nextItems };
      });

    case 'toggleStepMedia':
      return state.map((sec) => {
        if (sec.id !== action.sectionId || sec.kind !== 'steps') return sec;
        const nextItems = sec.items.map((raw, idx) => {
          if (idx !== action.itemIndex) return raw;
          const step = raw as StepItem;
          const current = step.media_ids ?? [];
          const has = current.includes(action.mediaId);
          return {
            ...step,
            media_ids: has
              ? current.filter((id) => id !== action.mediaId)
              : [...current, action.mediaId],
          };
        });
        return { ...sec, items: nextItems };
      });

    default:
      return state;
  }
}

export function sanitizeSectionsForSave(sections: RecipeSection[]): RecipeSection[] {
  return reindex(
    sections.map((sec) => {
      const cleanedTitle = sec.title.trim() || 'Section';
      if (sec.kind === 'ingredients') {
        const items = (sec.items as IngredientItem[]).filter(
          (i) => i.name.trim() || i.qty.trim() || (i.note ?? '').trim(),
        );
        return { ...sec, title: cleanedTitle, items };
      }
      if (sec.kind === 'steps') {
        const items = (sec.items as StepItem[]).filter((s) => s.text.trim());
        return { ...sec, title: cleanedTitle, items };
      }
      const items = (sec.items as TextItem[]).filter((t) => t.text.trim());
      return { ...sec, title: cleanedTitle, items };
    }),
  );
}
