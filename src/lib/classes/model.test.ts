import { describe, expect, it } from 'vitest';

import {
  CLASS_CODE_ALPHABET,
  CLASS_CODE_LENGTH,
  classJoinPath,
  classJoinUrl,
  cleanName,
  generateClassCode,
  inviteFromFirestore,
  isClassCode,
  membershipFromFirestore,
  normalizeClassCode,
  sortMembers,
  stillInTeachersClass,
  type ClassMembership,
} from './model';

describe('class codes', () => {
  it('are six characters from an alphabet without look-alikes', () => {
    expect(CLASS_CODE_ALPHABET).not.toMatch(/[01IO]/);
    for (let i = 0; i < 50; i += 1) {
      const code = generateClassCode();
      expect(code).toHaveLength(CLASS_CODE_LENGTH);
      expect(isClassCode(code)).toBe(true);
    }
  });

  it('use the random source given', () => {
    expect(generateClassCode(() => 0)).toBe('AAAAAA');
    expect(generateClassCode(() => 0.9999)).toBe('999999');
  });

  it('read what people type: lowercase, spaces and dashes', () => {
    expect(normalizeClassCode(' k7m-2qx ')).toBe('K7M2QX');
    expect(isClassCode(normalizeClassCode('k7m 2qx'))).toBe(true);
  });

  it('reject wrong lengths and look-alike characters', () => {
    expect(isClassCode('K7M2Q')).toBe(false);
    expect(isClassCode('K7M2QXZ')).toBe(false);
    expect(isClassCode('K7M2Q0')).toBe(false);
    expect(isClassCode('K7M2QI')).toBe(false);
  });

  it('make a join link', () => {
    expect(classJoinPath('K7M2QX')).toBe('/join/K7M2QX');
    expect(classJoinUrl('K7M2QX', 'https://wordaround.app')).toBe('https://wordaround.app/join/K7M2QX');
  });
});

describe('names', () => {
  it('are trimmed, single-spaced and capped', () => {
    expect(cleanName('  Ms   Kovalenko \n', 60)).toBe('Ms Kovalenko');
    expect(cleanName('abcdef', 3)).toBe('abc');
    expect(cleanName('   ', 10)).toBe('');
  });

  it('sort the roster alphabetically, ignoring case', () => {
    const roster = sortMembers([
      { uid: '1', name: 'olena', joinedAt: 0 },
      { uid: '2', name: 'Andrii', joinedAt: 0 },
      { uid: '3', name: 'Bohdana', joinedAt: 0 },
    ]);
    expect(roster.map((m) => m.uid)).toEqual(['2', '3', '1']);
  });
});

describe('reading documents', () => {
  it('drops an invite or membership without its ids', () => {
    expect(inviteFromFirestore('K7M2QX', { classId: 'c1' })).toBeNull();
    expect(inviteFromFirestore('K7M2QX', { classId: 'c1', ownerId: 't1', className: 'B1' })).toEqual({
      code: 'K7M2QX',
      classId: 'c1',
      ownerId: 't1',
      className: 'B1',
      teacherName: '',
    });
    expect(membershipFromFirestore('c1', { className: 'B1' })).toBeNull();
  });
});

describe('the consent shared by a teacher’s classes', () => {
  const m = (classId: string, teacherId: string): ClassMembership => ({
    classId,
    teacherId,
    className: classId,
    teacherName: '',
    joinedAt: 0,
  });

  it('stays while the student is in another class of the same teacher', () => {
    expect(stillInTeachersClass([m('a', 't1'), m('b', 't1')], 't1', 'a')).toBe(true);
  });

  it('goes with the last class of that teacher', () => {
    expect(stillInTeachersClass([m('a', 't1'), m('b', 't2')], 't1', 'a')).toBe(false);
    expect(stillInTeachersClass([m('a', 't1')], 't1', 'a')).toBe(false);
  });
});
