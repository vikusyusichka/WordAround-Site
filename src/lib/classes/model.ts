/* Classes: a teacher, their students, and the code students join with.

   Whoever creates a class is its teacher. A student joins by themself, with
   the class's link or code, after a screen that says what the teacher will
   see. Joining writes three records in one batch:

     classes/{id}/members/{student}          the teacher's roster
     users/{student}/classMemberships/{id}   the student's own list of classes
     users/{student}/teacherLinks/{teacher}  the consent: while it exists, the
                                             teacher may read the student's
                                             activity (see firestore.rules)

   Students never see each other: only the teacher can list the roster.

   The code's own document (classCodes/{code}) carries what the join screen
   shows, the class and teacher names, so the class itself is readable by its
   teacher and students only. A removed student still knows the class id but
   cannot read the class, so cannot learn a new code from it. */

import { tsToMillis } from '@/lib/firestore';

export const CLASS_NAME_MAX = 80;
export const PERSON_NAME_MAX = 60;

/** A class as its teacher and students see it. */
export interface ClassInfo {
  id: string;
  name: string;
  ownerId: string;
  /** The teacher's name as they gave it for this class. */
  teacherName: string;
  /** The current join code. */
  code: string;
  createdAt: number;
  updatedAt: number;
}

/** What a join code leads to, readable by anyone signed in. */
export interface ClassInvite {
  code: string;
  classId: string;
  ownerId: string;
  className: string;
  teacherName: string;
}

/** A student on a class's roster. */
export interface ClassMember {
  uid: string;
  /** The name the student gave when joining. */
  name: string;
  joinedAt: number;
}

/** A class the signed-in student is in, from their own records. The names are
    copies from when they joined, refreshed when they open the class. */
export interface ClassMembership {
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  joinedAt: number;
}

// MARK: - Join codes

/* No 0/O and 1/I: a code is read off a board or dictated, and those pairs
   are the ones people mix up. 32 letters, 6 places: about a billion codes. */
export const CLASS_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CLASS_CODE_LENGTH = 6;

const secureRandom = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

export const generateClassCode = (random: () => number = secureRandom): string => {
  let code = '';
  for (let i = 0; i < CLASS_CODE_LENGTH; i += 1) {
    code += CLASS_CODE_ALPHABET[Math.floor(random() * CLASS_CODE_ALPHABET.length)];
  }
  return code;
};

/** What someone typed or pasted, as a code: capitals, without spaces or dashes. */
export const normalizeClassCode = (input: string): string => input.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const isClassCode = (value: string): boolean =>
  value.length === CLASS_CODE_LENGTH && [...value].every((ch) => CLASS_CODE_ALPHABET.includes(ch));

export const classJoinPath = (code: string): string => `/join/${encodeURIComponent(code)}`;

export const classJoinUrl = (code: string, origin: string): string => `${origin}${classJoinPath(code)}`;

// MARK: - Names

/** Trimmed, inner runs of spaces collapsed, cut to `max`. */
export const cleanName = (value: string, max: number): string =>
  value.trim().replace(/\s+/g, ' ').slice(0, max).trim();

// MARK: - Reading documents

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export const classFromFirestore = (id: string, data: Record<string, unknown>): ClassInfo => ({
  id,
  name: str(data.name),
  ownerId: str(data.ownerId),
  teacherName: str(data.teacherName),
  code: str(data.code),
  createdAt: tsToMillis(data.createdAt),
  updatedAt: tsToMillis(data.updatedAt ?? data.createdAt),
});

export const inviteFromFirestore = (code: string, data: Record<string, unknown>): ClassInvite | null => {
  const classId = str(data.classId);
  const ownerId = str(data.ownerId);
  if (!classId || !ownerId) return null;
  return { code, classId, ownerId, className: str(data.className), teacherName: str(data.teacherName) };
};

export const memberFromFirestore = (uid: string, data: Record<string, unknown>): ClassMember => ({
  uid,
  name: str(data.name),
  joinedAt: tsToMillis(data.joinedAt),
});

export const membershipFromFirestore = (
  classId: string,
  data: Record<string, unknown>,
): ClassMembership | null => {
  const teacherId = str(data.teacherId);
  if (!teacherId) return null;
  return {
    classId,
    className: str(data.className),
    teacherId,
    teacherName: str(data.teacherName),
    joinedAt: tsToMillis(data.joinedAt),
  };
};

// MARK: - Rules of thumb

/** Newest first. */
export const sortClasses = (classes: ClassInfo[]): ClassInfo[] =>
  [...classes].sort((a, b) => b.createdAt - a.createdAt);

export const sortMemberships = (memberships: ClassMembership[]): ClassMembership[] =>
  [...memberships].sort((a, b) => b.joinedAt - a.joinedAt);

/** The roster in alphabetical order. */
export const sortMembers = (members: ClassMember[], locale?: string): ClassMember[] =>
  [...members].sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' }));

/**
 * Whether a student is still in another class of the same teacher, other than
 * `exceptClassId`. Their consent record for that teacher is shared by all of
 * that teacher's classes, so leaving one must not withdraw it from the others.
 */
export const stillInTeachersClass = (
  memberships: ClassMembership[],
  teacherId: string,
  exceptClassId: string,
): boolean => memberships.some((m) => m.teacherId === teacherId && m.classId !== exceptClassId);
