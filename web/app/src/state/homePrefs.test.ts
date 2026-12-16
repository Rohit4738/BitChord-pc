import { beforeEach, describe, expect, it } from 'vitest';
import type { Shelf } from '@/data/music/types';
import { applyHomeCustomization, useHomePrefs } from './homePrefs';

const shelf = (title: string, layout: Shelf['layout'] = 'square'): Shelf => ({
  title,
  strapline: null,
  layout,
  items: [],
  seeAll: null,
});

describe('homePrefs', () => {
  beforeEach(() => {
    useHomePrefs.getState().resetCustomization();
  });

  it('filters hidden sections and optional video shelves cleanly', () => {
    const input = [shelf('Listen again'), shelf('Music Videos', 'video'), shelf('Quick picks')];
    useHomePrefs.getState().setShowVideos(false);
    useHomePrefs.getState().toggleHiddenTitle('Quick picks');

    const out = applyHomeCustomization(input, useHomePrefs.getState());
    expect(out.map((s) => s.title)).toEqual(['Listen again']);
  });

  it('reorders sections according to saved order while keeping new shelves at end', () => {
    const input = [shelf('Alpha'), shelf('Beta'), shelf('Gamma'), shelf('New Shelf')];
    useHomePrefs.getState().moveSection('Gamma', -1, input.map((s) => s.title));
    const out = applyHomeCustomization(input, useHomePrefs.getState());
    expect(out.map((s) => s.title)).toEqual(['Alpha', 'Gamma', 'Beta', 'New Shelf']);
  });
});
