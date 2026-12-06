import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({ db: {}, storage: {} }));
vi.mock('firebase/firestore', () => ({}));
vi.mock('firebase/storage', () => ({}));

import { withVersion } from './userProfileService';

describe('withVersion', () => {
  /* A new photo goes to the same Storage path; without a stamp of its own the
     browser kept showing the old picture it had for that URL. */
  it('adds a version stamp and keeps the download token', () => {
    const url =
      'https://firebasestorage.googleapis.com/v0/b/app.appspot.com/o/users%2Fu1%2Fprofile%2Favatar.jpg?alt=media&token=abc-123';
    const next = new URL(withVersion(url, 42));
    expect(next.pathname).toBe('/v0/b/app.appspot.com/o/users%2Fu1%2Fprofile%2Favatar.jpg');
    expect(next.searchParams.get('alt')).toBe('media');
    expect(next.searchParams.get('token')).toBe('abc-123');
    expect(next.searchParams.get('v')).toBe('42');
  });

  it('replaces an earlier stamp instead of adding another', () => {
    const next = new URL(withVersion('https://example.com/a.jpg?v=1', 2));
    expect(next.searchParams.getAll('v')).toEqual(['2']);
  });

  it('leaves a URL it cannot read as it is', () => {
    expect(withVersion('not a url', 1)).toBe('not a url');
  });
});
