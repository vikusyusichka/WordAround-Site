import { beforeEach, describe, expect, it } from 'vitest';

import {
  forgetReturnTo,
  peekReturnTo,
  rememberReturnTo,
  RETURN_TO_MAX_AGE_MS,
  safeReturnPath,
  takeReturnTo,
} from './returnTo';

describe('safeReturnPath', () => {
  it('keeps a same-site path with its search and hash', () => {
    expect(safeReturnPath('/s/abc')).toBe('/s/abc');
    expect(safeReturnPath('/sets/1?tab=cards#top')).toBe('/sets/1?tab=cards#top');
  });

  it('rejects anything that is not a plain path', () => {
    expect(safeReturnPath(undefined)).toBeNull();
    expect(safeReturnPath(42)).toBeNull();
    expect(safeReturnPath('')).toBeNull();
    expect(safeReturnPath('sets/1')).toBeNull();
    expect(safeReturnPath('https://evil.example/s/1')).toBeNull();
    expect(safeReturnPath('javascript:alert(1)')).toBeNull();
  });

  it('rejects protocol-relative tricks that would leave the site', () => {
    expect(safeReturnPath('//evil.example/s/1')).toBeNull();
    expect(safeReturnPath('/\\evil.example/s/1')).toBeNull();
  });

  it('rejects the auth flow and the default landing pages', () => {
    expect(safeReturnPath('/')).toBeNull();
    expect(safeReturnPath('/home')).toBeNull();
    expect(safeReturnPath('/auth/sign-in')).toBeNull();
    expect(safeReturnPath('/auth')).toBeNull();
    expect(safeReturnPath('/verify-email')).toBeNull();
    expect(safeReturnPath('/onboarding')).toBeNull();
  });

  it('only blocks whole path segments', () => {
    expect(safeReturnPath('/authors/1')).toBe('/authors/1');
    expect(safeReturnPath('/homework')).toBe('/homework');
  });
});

describe('remember / take', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns the remembered path once, then nothing', () => {
    rememberReturnTo('/join/ABC123');
    expect(peekReturnTo()).toBe('/join/ABC123');
    expect(takeReturnTo()).toBe('/join/ABC123');
    expect(takeReturnTo()).toBeNull();
  });

  it('ignores unsafe paths instead of storing them', () => {
    rememberReturnTo('//evil.example');
    expect(takeReturnTo()).toBeNull();
  });

  it('a newer intent replaces an older one', () => {
    rememberReturnTo('/s/first');
    rememberReturnTo('/s/second');
    expect(takeReturnTo()).toBe('/s/second');
  });

  it('expires after the max age and is cleared when taken', () => {
    const start = 1_000_000;
    rememberReturnTo('/s/abc', start);
    expect(peekReturnTo(start + RETURN_TO_MAX_AGE_MS)).toBe('/s/abc');
    expect(takeReturnTo(start + RETURN_TO_MAX_AGE_MS + 1)).toBeNull();
    expect(localStorage.getItem('wa.returnTo')).toBeNull();
  });

  it('re-validates what is in storage', () => {
    localStorage.setItem('wa.returnTo', JSON.stringify({ path: '//evil.example', at: Date.now() }));
    expect(takeReturnTo()).toBeNull();
    localStorage.setItem('wa.returnTo', 'not json');
    expect(takeReturnTo()).toBeNull();
  });

  it('forget clears it', () => {
    rememberReturnTo('/s/abc');
    forgetReturnTo();
    expect(peekReturnTo()).toBeNull();
  });
});
