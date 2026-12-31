import { describe, expect, it } from 'vitest';
import {
  sanitizeSectionsForSave,
  sectionReducer,
} from '@/services/sectionReducer';
import type { IngredientItem, RecipeSection, StepItem } from '@/types/domain';

const baseSections: RecipeSection[] = [
  {
    id: 's1',
    kind: 'ingredients',
    title: 'Ingredients',
    position: 0,
    items: [{ qty: '1', unit: 'cup', name: 'Dal', note: '' }],
  },
  {
    id: 's2',
    kind: 'steps',
    title: 'Process',
    position: 1,
    items: [{ text: 'Wash dal', media_ids: [], timer_sec: null }],
  },
];

describe('sectionReducer', () => {
  it('adds, renames, reorders, and removes dynamic custom sections', () => {
    let state = sectionReducer(baseSections, {
      type: 'addSection',
      kind: 'steps',
      title: 'Tadka',
      id: 's3',
    });
    expect(state.map((s) => s.title)).toEqual(['Ingredients', 'Process', 'Tadka']);
    expect(state.map((s) => s.position)).toEqual([0, 1, 2]);

    state = sectionReducer(state, {
      type: 'moveSection',
      sectionId: 's3',
      direction: 'up',
    });
    expect(state.map((s) => s.id)).toEqual(['s1', 's3', 's2']);
    expect(state.map((s) => s.position)).toEqual([0, 1, 2]);

    state = sectionReducer(state, {
      type: 'renameSection',
      sectionId: 's3',
      title: 'Tempering',
    });
    expect(state[1].title).toBe('Tempering');

    state = sectionReducer(state, {
      type: 'removeSection',
      sectionId: 's2',
    });
    expect(state.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(state.map((s) => s.position)).toEqual([0, 1]);
  });

  it('adds/updates/removes items and toggles attached step media', () => {
    let state = sectionReducer(baseSections, { type: 'addItem', sectionId: 's1' });
    state = sectionReducer(state, {
      type: 'updateItem',
      sectionId: 's1',
      itemIndex: 1,
      patch: { qty: '2', unit: 'tsp', name: 'Ghee' },
    });
    expect((state[0].items[1] as IngredientItem).name).toBe('Ghee');

    state = sectionReducer(state, {
      type: 'toggleStepMedia',
      sectionId: 's2',
      itemIndex: 0,
      mediaId: 'm1',
    });
    expect((state[1].items[0] as StepItem).media_ids).toEqual(['m1']);

    state = sectionReducer(state, {
      type: 'toggleStepMedia',
      sectionId: 's2',
      itemIndex: 0,
      mediaId: 'm1',
    });
    expect((state[1].items[0] as StepItem).media_ids).toEqual([]);
  });

  it('strips empty trailing rows when sanitizing sections for save', () => {
    const dirty = sectionReducer(baseSections, { type: 'addItem', sectionId: 's1' });
    const cleaned = sanitizeSectionsForSave(dirty);
    expect(cleaned[0].items).toHaveLength(1);
    expect((cleaned[0].items[0] as IngredientItem).name).toBe('Dal');
  });
});

import { formatIngredientLine } from '@/types/domain';

describe('formatIngredientLine', () => {
  it('formats ingredients cleanly as Ingredient - Quantity', () => {
    expect(
      formatIngredientLine({ name: 'Salt', qty: 'To taste', unit: '', note: '' }),
    ).toBe('Salt - To taste');
    expect(
      formatIngredientLine({ name: 'Eggs', qty: '2', unit: '', note: '' }),
    ).toBe('Eggs - 2');
    expect(
      formatIngredientLine({ name: 'Water', qty: '2 cups', unit: '', note: '' }),
    ).toBe('Water - 2 cups');
    expect(
      formatIngredientLine({ name: 'Toor dal', qty: '1', unit: 'cup', note: 'soaked' }),
    ).toBe('Toor dal - 1 cup (soaked)');
    expect(
      formatIngredientLine({ name: 'Coriander', qty: '', unit: '', note: 'chopped' }),
    ).toBe('Coriander (chopped)');
  });
});
