/* Reading and writing a class's assignments. What they are and how their
   progress is counted: model.ts. */
import { deleteDoc, getDocs, setDoc } from 'firebase/firestore';

import { assignmentDoc, assignmentsCollection } from '@/lib/firestore';

import { assignmentData, assignmentFromFirestore, type Assignment, type NewAssignment } from './model';

export const fetchAssignments = async (classId: string): Promise<Assignment[]> => {
  const snap = await getDocs(assignmentsCollection(classId));
  return snap.docs.flatMap((d) => assignmentFromFirestore(classId, d.id, d.data()) ?? []);
};

export const createAssignment = async (
  classId: string,
  input: NewAssignment,
  now: number = Date.now(),
): Promise<Assignment> => {
  const id = crypto.randomUUID();
  const data = assignmentData(input, now);
  await setDoc(assignmentDoc(classId, id), data);
  return { id, classId, ...data };
};

export const deleteAssignment = (classId: string, id: string): Promise<void> => deleteDoc(assignmentDoc(classId, id));
