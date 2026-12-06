/* QA: a second editor tab saving a new description put back the title it had
   seen, undoing a rename made in the first tab. */
import { describe, expect, it } from 'vitest';

import { buildSetInfoPatch, conflictingFields } from './setInfoPatch';
import type { SetInfoValues } from './createSetValidation';
import type { FlashcardSet } from './models';
import { DEFAULT_SET_ICON } from './iconSuggester';

const base: FlashcardSet = {
  id: 's1',
  ownerUID: 'u1',
  ownerEmail: '',
  title: 'QA Alpha 55 revision two',
  description: 'Old description',
  privacy: 'Private',
  folderID: null,
  folderName: null,
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'book.fill' },
  cards: [],
  createdAt: 1,
  updatedAt: 2,
};

const baseValues: SetInfoValues = {
  title: base.title,
  description: base.description,
  visibility: 'private',
  folderID: null,
  folderName: null,
  colorId: 'blue',
  iconName: 'book.fill',
};

describe('buildSetInfoPatch', () => {
  it('holds only what this editor changed', () => {
    const patch = buildSetInfoPatch({
      base,
      baseValues,
      values: { ...baseValues, description: '  New description ' },
    });
    expect(patch).toEqual({ description: 'New description' });
  });

  it('is empty when nothing was changed', () => {
    expect(buildSetInfoPatch({ base, baseValues, values: { ...baseValues } })).toEqual({});
  });

  it('maps the form to the stored fields', () => {
    const patch = buildSetInfoPatch({
      base,
      baseValues,
      values: {
        ...baseValues,
        visibility: 'public',
        folderID: 'f1',
        folderName: 'Trips',
        colorId: 'green',
        iconName: 'airplane',
      },
    });
    expect(patch).toMatchObject({
      privacy: 'Public',
      folderID: 'f1',
      folderName: 'Trips',
      icon: { type: 'systemName', value: 'airplane' },
    });
    expect(patch.colorHex).toMatch(/^#/);
    expect(patch.title).toBeUndefined();
  });

  it('lets a new title suggest a new icon when the default icon is picked', () => {
    const values = { ...baseValues, iconName: DEFAULT_SET_ICON };
    const patch = buildSetInfoPatch({
      base,
      baseValues: values,
      values: { ...values, title: 'Travel words' },
    });
    expect(patch.title).toBe('Travel words');
    expect(patch.icon?.type).toBe('systemName');
  });
});

describe('conflictingFields', () => {
  it('none when the other tab changed a different field', () => {
    const server = { ...base, title: 'QA Alpha newer first' };
    expect(conflictingFields(base, server, { description: 'New description' })).toEqual([]);
  });

  it('the field both changed, to different things', () => {
    const server = { ...base, title: 'QA Alpha newer first' };
    expect(conflictingFields(base, server, { title: 'Mine' })).toEqual(['title']);
  });

  it('none when both made the same change', () => {
    const server = { ...base, title: 'Same' };
    expect(conflictingFields(base, server, { title: 'Same' })).toEqual([]);
  });

  it('compares folders and icons by value', () => {
    const server = { ...base, folderID: 'f2', icon: { type: 'systemName' as const, value: 'star' } };
    expect(
      conflictingFields(base, server, {
        folderID: 'f1',
        folderName: 'One',
        icon: { type: 'systemName', value: 'airplane' },
      }),
    ).toEqual(['folderID', 'icon']);
  });
});
