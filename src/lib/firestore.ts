/* Small Firestore helpers shared by the feature services. Keeps Timestamp
   conversion + collection paths in one place. */
import { collection, doc, Timestamp } from 'firebase/firestore';
import type { CollectionReference, DocumentData } from 'firebase/firestore';

import { db } from '@/lib/firebase';

/** Firestore Timestamp (or a raw millis/seconds shape) → epoch millis. */
export const tsToMillis = (value: unknown): number => {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'seconds' in value) {
    return (value as { seconds: number }).seconds * 1000;
  }
  if (typeof value === 'number') return value;
  return Date.now();
};

/** Epoch millis → Firestore Timestamp for writes. */
export const millisToTs = (millis: number): Timestamp => Timestamp.fromMillis(millis);

/* Collection references under the signed-in user's document. */
export const foldersCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'folders');

export const flashcardSetsCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'flashcardSets');

export const folderDoc = (uid: string, id: string) => doc(foldersCollection(uid), id);
export const flashcardSetDoc = (uid: string, id: string) => doc(flashcardSetsCollection(uid), id);

/* One document per set with the learner's card progress. A subcollection of the
   set rather than fields on it: iOS rewrites the whole set document and knows
   nothing of progress, and the live rules already cover
   flashcardSets/{setId}/{document=**}. */
export const cardProgressDoc = (uid: string, setId: string) =>
  doc(flashcardSetDoc(uid, setId), 'progress', 'cards');

/* Sharing: a copy of every set shared by link or publicly, readable by anyone
   (see sharedSetService.ts). Top-level, so a reader never needs to know whose
   set it is to open it. */
export const sharedSetsCollection = (): CollectionReference<DocumentData> =>
  collection(db, 'sharedSets');

export const sharedSetDoc = (setId: string) => doc(sharedSetsCollection(), setId);

export const sharedFoldersCollection = (): CollectionReference<DocumentData> =>
  collection(db, 'sharedFolders');

export const sharedFolderDoc = (folderId: string) => doc(sharedFoldersCollection(), folderId);

/* The learner's card progress on someone else's shared set. Their own sets keep
   it under flashcardSets/{id}/progress; a set they don't own has nowhere there. */
export const sharedSetProgressDoc = (uid: string, setId: string) =>
  doc(collection(db, 'users', uid, 'sharedSetProgress'), setId);

/* What the learner did: one doc per finished exercise, one per local day. */
export const activityEventsCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'activityEvents');

export const activityDaysCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'activityDays');

export const activityDayDoc = (uid: string, day: string) => doc(activityDaysCollection(uid), day);

/* Classes (see lib/classes/model.ts): the class with its roster, the codes
   students join with, and the student's own records of joining. */
export const classesCollection = (): CollectionReference<DocumentData> => collection(db, 'classes');

export const classDoc = (classId: string) => doc(classesCollection(), classId);

export const classCodeDoc = (code: string) => doc(collection(db, 'classCodes'), code);

export const classMembersCollection = (classId: string): CollectionReference<DocumentData> =>
  collection(db, 'classes', classId, 'members');

export const classMemberDoc = (classId: string, uid: string) => doc(classMembersCollection(classId), uid);

export const assignmentsCollection = (classId: string): CollectionReference<DocumentData> =>
  collection(db, 'classes', classId, 'assignments');

export const assignmentDoc = (classId: string, id: string) => doc(assignmentsCollection(classId), id);

export const classMembershipsCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'classMemberships');

export const classMembershipDoc = (uid: string, classId: string) =>
  doc(classMembershipsCollection(uid), classId);

export const teacherLinkDoc = (uid: string, teacherId: string) =>
  doc(collection(db, 'users', uid, 'teacherLinks'), teacherId);

/* Grammar notes (Phase 4D): topics under the user, notes as a subcollection. */
export const grammarTopicsCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'grammarNoteTopics');

export const grammarTopicDoc = (uid: string, id: string) => doc(grammarTopicsCollection(uid), id);

export const grammarNotesCollection = (
  uid: string,
  topicId: string,
): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'grammarNoteTopics', topicId, 'notes');

export const grammarNoteDoc = (uid: string, topicId: string, id: string) =>
  doc(grammarNotesCollection(uid, topicId), id);

/* Reading items (Phase 5): one collection for every reading mode. */
export const readingItemsCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'readingItems');

export const readingItemDoc = (uid: string, id: string) =>
  doc(readingItemsCollection(uid), id);

/* Grammar review items (Phase 4D3): flat per-user collection. */
export const grammarReviewItemsCollection = (uid: string): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'grammarReviewItems');

export const grammarReviewItemDoc = (uid: string, id: string) =>
  doc(grammarReviewItemsCollection(uid), id);

/* Grammar quizzes (Phase 4D2): subcollection of a note. */
export const grammarQuizzesCollection = (
  uid: string,
  topicId: string,
  noteId: string,
): CollectionReference<DocumentData> =>
  collection(db, 'users', uid, 'grammarNoteTopics', topicId, 'notes', noteId, 'quizzes');

export const grammarQuizDoc = (uid: string, topicId: string, noteId: string, id: string) =>
  doc(grammarQuizzesCollection(uid, topicId, noteId), id);
