/* Reading and writing classes in Firestore. The shapes and the reasons behind
   them are in model.ts; what each side may do is in firestore.rules. */
import { getDoc, getDocs, query, where, writeBatch, type WriteBatch } from 'firebase/firestore';

import {
  generateClassCode,
  classFromFirestore,
  inviteFromFirestore,
  memberFromFirestore,
  membershipFromFirestore,
  stillInTeachersClass,
  type ClassInfo,
  type ClassInvite,
  type ClassMember,
  type ClassMembership,
} from '@/lib/classes/model';
import { db } from '@/lib/firebase';
import {
  assignmentDoc,
  assignmentsCollection,
  classCodeDoc,
  classDoc,
  classMemberDoc,
  classMembersCollection,
  classMembershipDoc,
  classMembershipsCollection,
  classesCollection,
  millisToTs,
  teacherLinkDoc,
} from '@/lib/firestore';

/* A new code that happens to be taken is refused by the rules (it would be an
   update of someone else's code), so try a few. */
const CODE_TRIES = 4;

/* Firestore takes at most 500 writes in a batch. */
const BATCH_LIMIT = 450;

const isPermissionDenied = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'permission-denied';

const inviteData = (cls: Pick<ClassInfo, 'id' | 'ownerId' | 'name' | 'teacherName'>) => ({
  classId: cls.id,
  ownerId: cls.ownerId,
  className: cls.name,
  teacherName: cls.teacherName,
});

/** Runs `write` with fresh codes until one is free. */
const withFreeCode = async <T>(write: (code: string) => Promise<T>): Promise<T> => {
  let lastError: unknown;
  for (let attempt = 0; attempt < CODE_TRIES; attempt += 1) {
    try {
      return await write(generateClassCode());
    } catch (error) {
      if (!isPermissionDenied(error)) throw error;
      lastError = error;
    }
  }
  throw lastError;
};

// MARK: - Teacher

export const createClass = (
  owner: { uid: string; teacherName: string },
  name: string,
  now: number = Date.now(),
): Promise<ClassInfo> => {
  const id = crypto.randomUUID();
  return withFreeCode(async (code) => {
    const cls: ClassInfo = {
      id,
      name,
      ownerId: owner.uid,
      teacherName: owner.teacherName,
      code,
      createdAt: now,
      updatedAt: now,
    };
    const batch = writeBatch(db);
    batch.set(classDoc(id), {
      name,
      ownerId: owner.uid,
      teacherName: owner.teacherName,
      code,
      createdAt: millisToTs(now),
      updatedAt: millisToTs(now),
    });
    batch.set(classCodeDoc(code), inviteData(cls));
    await batch.commit();
    return cls;
  });
};

export const fetchTeachingClasses = async (uid: string): Promise<ClassInfo[]> => {
  const snap = await getDocs(query(classesCollection(), where('ownerId', '==', uid)));
  return snap.docs.map((d) => classFromFirestore(d.id, d.data()));
};

/** A class's name and the teacher's name, on the class and on its code. */
export const updateClass = async (
  cls: ClassInfo,
  changes: { name: string; teacherName: string },
  now: number = Date.now(),
): Promise<void> => {
  const batch = writeBatch(db);
  batch.update(classDoc(cls.id), { ...changes, updatedAt: millisToTs(now) });
  batch.update(classCodeDoc(cls.code), { className: changes.name, teacherName: changes.teacherName });
  await batch.commit();
};

/** Swaps the class's code for a new one; the old link and code stop working. */
export const replaceClassCode = (cls: ClassInfo, now: number = Date.now()): Promise<string> =>
  withFreeCode(async (code) => {
    const batch = writeBatch(db);
    batch.set(classCodeDoc(code), inviteData(cls));
    batch.update(classDoc(cls.id), { code, updatedAt: millisToTs(now) });
    if (cls.code) batch.delete(classCodeDoc(cls.code));
    await batch.commit();
    return code;
  });

export const fetchMembers = async (classId: string): Promise<ClassMember[]> => {
  const snap = await getDocs(classMembersCollection(classId));
  return snap.docs.map((d) => memberFromFirestore(d.id, d.data()));
};

/** Everyone in any of these classes. */
const membersOf = async (classIds: string[]): Promise<Set<string>> => {
  const rosters = await Promise.all(classIds.map(fetchMembers));
  return new Set(rosters.flat().map((m) => m.uid));
};

/* The three records a student's place in a class is made of. The consent
   goes too, unless they are in another of this teacher's classes. */
const removeFromClass = (
  batch: WriteBatch,
  classId: string,
  teacherId: string,
  studentUid: string,
  keepConsent: boolean,
) => {
  batch.delete(classMemberDoc(classId, studentUid));
  batch.delete(classMembershipDoc(studentUid, classId));
  if (!keepConsent) batch.delete(teacherLinkDoc(studentUid, teacherId));
};

/** Takes a student out of a class. `otherClassIds` are the teacher's other classes. */
export const removeStudent = async (
  cls: ClassInfo,
  studentUid: string,
  otherClassIds: string[],
): Promise<void> => {
  const elsewhere = await membersOf(otherClassIds);
  const batch = writeBatch(db);
  removeFromClass(batch, cls.id, cls.ownerId, studentUid, elsewhere.has(studentUid));
  await batch.commit();
};

/**
 * Deletes a class: every student leaves it and its assignments go first (the
 * rules look the class up to let the teacher do that), then its code and the
 * class itself.
 */
export const deleteClass = async (cls: ClassInfo, otherClassIds: string[]): Promise<void> => {
  const [members, elsewhere, assignments] = await Promise.all([
    fetchMembers(cls.id),
    membersOf(otherClassIds),
    getDocs(assignmentsCollection(cls.id)),
  ]);
  for (let start = 0; start < assignments.docs.length; start += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const d of assignments.docs.slice(start, start + BATCH_LIMIT)) batch.delete(assignmentDoc(cls.id, d.id));
    await batch.commit();
  }
  const perStudent = 3;
  const perBatch = Math.floor(BATCH_LIMIT / perStudent);
  for (let start = 0; start < members.length; start += perBatch) {
    const batch = writeBatch(db);
    for (const member of members.slice(start, start + perBatch)) {
      removeFromClass(batch, cls.id, cls.ownerId, member.uid, elsewhere.has(member.uid));
    }
    await batch.commit();
  }
  const batch = writeBatch(db);
  if (cls.code) batch.delete(classCodeDoc(cls.code));
  batch.delete(classDoc(cls.id));
  await batch.commit();
};

// MARK: - Student

/** What a code leads to; null when no class has it. */
export const fetchInvite = async (code: string): Promise<ClassInvite | null> => {
  const snap = await getDoc(classCodeDoc(code));
  return snap.exists() ? inviteFromFirestore(code, snap.data()) : null;
};

/**
 * A class, for its teacher or a student in it. Null when it is gone or the
 * reader is no longer in it: the rules refuse both alike, and to the reader
 * they are the same — the class isn't there for them any more.
 */
export const fetchClass = async (classId: string): Promise<ClassInfo | null> => {
  try {
    const snap = await getDoc(classDoc(classId));
    return snap.exists() ? classFromFirestore(snap.id, snap.data()) : null;
  } catch (error) {
    if (isPermissionDenied(error)) return null;
    throw error;
  }
};

export const fetchMemberships = async (uid: string): Promise<ClassMembership[]> => {
  const snap = await getDocs(classMembershipsCollection(uid));
  return snap.docs.flatMap((d) => membershipFromFirestore(d.id, d.data()) ?? []);
};

export const joinClass = async (
  invite: ClassInvite,
  student: { uid: string; name: string },
  now: number = Date.now(),
): Promise<ClassMembership> => {
  const joinedAt = millisToTs(now);
  const batch = writeBatch(db);
  batch.set(classMemberDoc(invite.classId, student.uid), {
    uid: student.uid,
    name: student.name,
    code: invite.code,
    joinedAt,
  });
  batch.set(classMembershipDoc(student.uid, invite.classId), {
    classId: invite.classId,
    className: invite.className,
    teacherId: invite.ownerId,
    teacherName: invite.teacherName,
    joinedAt,
  });
  batch.set(teacherLinkDoc(student.uid, invite.ownerId), {
    teacherId: invite.ownerId,
    teacherName: invite.teacherName,
    updatedAt: joinedAt,
  });
  await batch.commit();
  return {
    classId: invite.classId,
    className: invite.className,
    teacherId: invite.ownerId,
    teacherName: invite.teacherName,
    joinedAt: now,
  };
};

/** Leaves a class. `memberships` are all the student's classes. */
export const leaveClass = async (
  uid: string,
  membership: ClassMembership,
  memberships: ClassMembership[],
): Promise<void> => {
  const batch = writeBatch(db);
  removeFromClass(
    batch,
    membership.classId,
    membership.teacherId,
    uid,
    stillInTeachersClass(memberships, membership.teacherId, membership.classId),
  );
  await batch.commit();
};

/** Brings the student's copy of the class and teacher names up to date. */
export const refreshMembershipNames = async (
  uid: string,
  cls: Pick<ClassInfo, 'id' | 'name' | 'teacherName'>,
): Promise<void> => {
  const batch = writeBatch(db);
  batch.update(classMembershipDoc(uid, cls.id), { className: cls.name, teacherName: cls.teacherName });
  await batch.commit();
};
