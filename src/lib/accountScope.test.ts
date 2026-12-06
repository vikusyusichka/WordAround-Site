import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { accountKey, setActiveAccount } from '@/lib/accountScope';
import { recordPractice, totalToday } from '@/lib/dailyPracticeStats';
import { recentlyOpenedNotes, recordOpenedNote } from '@/lib/grammarRecommendations';
import { lastOpenedSetId, recordOpenedSet } from '@/lib/recentSets';

const note = { topicId: 't1', noteId: 'n1', title: 'Teacher note', previewText: 'secret' };

describe('accountScope', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    setActiveAccount(null);
    localStorage.clear();
  });

  it('keeps each account’s last note, last set and practice log apart (QA: shared browser)', () => {
    setActiveAccount('teacher');
    recordOpenedNote(note);
    recordOpenedSet('teacher-set');
    recordPractice({ skill: 'writing', value: 480 });

    setActiveAccount('student');
    expect(recentlyOpenedNotes()).toEqual([]);
    expect(lastOpenedSetId()).toBeNull();
    expect(totalToday('writing')).toBe(0);

    setActiveAccount('teacher');
    expect(recentlyOpenedNotes()[0]?.title).toBe('Teacher note');
    expect(lastOpenedSetId()).toBe('teacher-set');
    expect(totalToday('writing')).toBe(480);
  });

  it('drops a browser-wide last note instead of handing it to whoever signs in', () => {
    localStorage.setItem('grammarNotes.review.recentlyOpenedNotes', JSON.stringify([note]));
    setActiveAccount('student');
    expect(recentlyOpenedNotes()).toEqual([]);
    expect(localStorage.getItem('grammarNotes.review.recentlyOpenedNotes')).toBeNull();
  });

  it('moves a browser-wide practice log to the first account once', () => {
    localStorage.setItem('wa.dailyPracticeStats', '[]');
    setActiveAccount('first');
    expect(localStorage.getItem(accountKey('wa.dailyPracticeStats'))).toBe('[]');
    expect(localStorage.getItem('wa.dailyPracticeStats')).toBeNull();

    setActiveAccount('second');
    expect(localStorage.getItem(accountKey('wa.dailyPracticeStats'))).toBeNull();
  });
});
