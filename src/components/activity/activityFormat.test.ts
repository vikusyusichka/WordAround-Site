/* QA: My stats showed "1 words". */
import { afterAll, describe, expect, it } from 'vitest';

import i18n, { setAppLanguage } from '@/lib/i18n';
import type { ActivityEvent } from '@/lib/activity/model';
import { exerciseResult } from './activityFormat';

const result = (over: Partial<ActivityEvent>) =>
  exerciseResult({ kind: 'writeWords', ...over } as ActivityEvent, i18n.t);

describe('exerciseResult — counts in each language’s own form', () => {
  afterAll(() => setAppLanguage('en'));

  it('English: 1 word, 2 words, 1 point', async () => {
    await setAppLanguage('en');
    expect(result({ words: 1 })).toBe('1 word');
    expect(result({ words: 2 })).toBe('2 words');
    expect(result({ points: 1 })).toBe('1 point');
    expect(result({ points: 62, passed: true })).toBe('62 points · passed');
  });

  it('Ukrainian: слово, слова, слів', async () => {
    await setAppLanguage('uk');
    expect(result({ words: 1 })).toBe('1 слово');
    expect(result({ words: 3 })).toBe('3 слова');
    expect(result({ words: 5 })).toBe('5 слів');
    expect(result({ words: 21 })).toBe('21 слово');
  });

  it('a language without these words falls back to English forms', async () => {
    await setAppLanguage('ru');
    expect(result({ words: 1 })).toBe('1 word');
    expect(result({ words: 3 })).toBe('3 words');
  });
});
