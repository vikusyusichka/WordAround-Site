/* Assignments from both sides.

   The student: a class's work with how far they've got (useMyClassAssignments),
   and everything due across their classes (useMyAssignments, for Home).
   The teacher: each student's progress (useStudentsEvents), giving work and
   taking it back.

   Progress is never stored: it is counted from the activity log, read with
   keys under 'activity', so finishing an exercise refreshes it everywhere. */
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import { CLASSES_QUERY_ROOT, useMyMemberships } from '@/hooks/useClasses';
import { currentOwnerName } from '@/hooks/useSharedSets';
import { useUid } from '@/hooks/useUid';
import { ACTIVITY_QUERY_ROOT, fetchActivityEventsForRefs } from '@/lib/activity/activityStore';
import type { ActivityEvent } from '@/lib/activity/model';
import { createAssignment, deleteAssignment, fetchAssignments } from '@/lib/assignments/assignmentService';
import {
  assignmentRefIds,
  progressByAssignment,
  sortForStudent,
  type Assignment,
  type AssignmentMode,
  type AssignmentProgress,
} from '@/lib/assignments/model';
import type { ClassMember } from '@/lib/classes/model';
import { setTestVisibility } from '@/lib/customTests/customTestStorage';
import { testVisibility, type CustomTest } from '@/lib/customTests/model';
import type { FlashcardSet, Folder } from '@/lib/models';
import { testableCards } from '@/lib/setTestSession';
import { applyFolderVisibility, fetchSharedFolder } from '@/lib/sharedFolderService';
import { applySetVisibility, fetchSharedSet, isSharedCopyStale, publishSet } from '@/lib/sharedSetService';

export const assignmentsKey = (classId: string) => [CLASSES_QUERY_ROOT, 'assignments', classId] as const;

const refEventsKey = (uid: string | null, refIds: string[]) =>
  [ACTIVITY_QUERY_ROOT, 'refs', uid, [...refIds].sort().join(',')] as const;

const refIdsOf = (assignments: Assignment[]): string[] => [...new Set(assignments.flatMap(assignmentRefIds))];

export interface AssignmentWithProgress {
  assignment: Assignment;
  progress: AssignmentProgress;
}

export const useClassAssignments = (classId: string, enabled = true) =>
  useQuery({
    queryKey: assignmentsKey(classId),
    queryFn: () => fetchAssignments(classId),
    enabled: enabled && classId.length > 0,
  });

/** One learner's exercises on these sets and tests. */
const useRefEvents = (uid: string | null, refIds: string[], enabled: boolean) =>
  useQuery({
    queryKey: refEventsKey(uid, refIds),
    queryFn: () => fetchActivityEventsForRefs(uid as string, refIds),
    enabled: enabled && !!uid && refIds.length > 0,
  });

const withProgress = (assignments: Assignment[], events: ActivityEvent[], now: number) => {
  const progress = progressByAssignment(assignments, events, now);
  return sortForStudent(assignments.map((assignment) => ({ assignment, progress: progress.get(assignment.id)! })));
};

/** The signed-in student's work in one class, unfinished first. */
export const useMyClassAssignments = (classId: string) => {
  const uid = useUid();
  const assignments = useClassAssignments(classId);
  const refIds = refIdsOf(assignments.data ?? []);
  const events = useRefEvents(uid, refIds, !!assignments.data);
  const ready = assignments.data && (refIds.length === 0 || events.data);
  return {
    items: ready ? withProgress(assignments.data ?? [], events.data ?? [], Date.now()) : undefined,
    isError: assignments.isError || events.isError,
    refetch: () => {
      void assignments.refetch();
      void events.refetch();
    },
  };
};

/** Everything set for me across my classes, with the class's name. */
export const useMyAssignments = () => {
  const uid = useUid();
  const memberships = useMyMemberships();
  const classes = memberships.data ?? [];
  const lists = useQueries({
    queries: classes.map((m) => ({
      queryKey: assignmentsKey(m.classId),
      queryFn: () => fetchAssignments(m.classId),
    })),
  });
  /* A class I can no longer read (removed, deleted) just has nothing to show. */
  const settled = !!memberships.data && lists.every((q) => q.data || q.isError);
  const all = lists.flatMap((q) => q.data ?? []);
  const refIds = refIdsOf(all);
  const events = useRefEvents(uid, refIds, settled);
  const ready = settled && (refIds.length === 0 || events.data);
  const classNames = new Map(classes.map((m) => [m.classId, m.className]));
  return {
    items: ready
      ? withProgress(all, events.data ?? [], Date.now()).map((item) => ({
          ...item,
          className: classNames.get(item.assignment.classId) ?? '',
        }))
      : undefined,
  };
};

/** Each student's exercises on the class's assigned sets and tests. Only the
    class's teacher can read them, while each student's consent lasts.
    Per student: the events, undefined while loading, null if unreadable. */
export const useStudentsEvents = (
  members: ClassMember[] | undefined,
  assignments: Assignment[] | undefined,
): Map<string, ActivityEvent[] | null | undefined> => {
  const refIds = refIdsOf(assignments ?? []);
  const results = useQueries({
    queries: (members ?? []).map((m) => ({
      queryKey: refEventsKey(m.uid, refIds),
      queryFn: () => fetchActivityEventsForRefs(m.uid, refIds),
      enabled: refIds.length > 0,
    })),
  });
  /* No assignment, nothing to read: everyone has no events for it. */
  return new Map(
    (members ?? []).map((m, i) => {
      const result = results[i];
      return [m.uid, refIds.length === 0 ? [] : result?.isError ? null : result?.data];
    }),
  );
};

// MARK: - Giving work

export type AssignTarget =
  | { type: 'set'; set: FlashcardSet }
  | { type: 'folder'; folder: Folder; sets: FlashcardSet[] }
  | { type: 'customTest'; test: CustomTest };

export interface AssignInput {
  target: AssignTarget;
  mode: AssignmentMode;
  count: number;
  minPercent: number | null;
  minQuestions: number | null;
  dueAt: number;
  note: string;
}

/* Students have to be able to open what they are given. A private set,
   folder or test is shared by link (never listed on Discover); one already
   shared keeps how it is shared, and its copy is brought up to date. */
const shareWithClass = async (target: AssignTarget): Promise<void> => {
  const ownerName = currentOwnerName();
  if (target.type === 'set') {
    const previous = await fetchSharedSet(target.set.id);
    if (!previous) await applySetVisibility(target.set, 'link', ownerName, null);
    else if (isSharedCopyStale(target.set, previous)) await publishSet(target.set, previous.visibility, ownerName, previous);
  } else if (target.type === 'folder') {
    const previous = await fetchSharedFolder(target.folder.id);
    await applyFolderVisibility(target.folder, target.sets, previous?.visibility ?? 'link', ownerName, previous);
  } else if (testVisibility(target.test) === 'private') {
    await setTestVisibility(target.test, 'link');
  }
};

const describe = (target: AssignTarget) => {
  if (target.type === 'set') {
    return {
      targetId: target.set.id,
      title: target.set.title,
      sets: [{ id: target.set.id, title: target.set.title, cards: testableCards(target.set.cards).length }],
    };
  }
  if (target.type === 'folder') {
    return {
      targetId: target.folder.id,
      title: target.folder.title,
      sets: target.sets.map((s) => ({ id: s.id, title: s.title, cards: testableCards(s.cards).length })),
    };
  }
  return { targetId: target.test.id, title: target.test.title, sets: [] };
};

export const useCreateAssignment = (classId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ target, ...rest }: AssignInput) => {
      await shareWithClass(target);
      return createAssignment(classId, { type: target.type, ...describe(target), ...rest });
    },
    onSuccess: () => {
      for (const root of [CLASSES_QUERY_ROOT, 'sharedSets', 'sharedSet', 'sharedFolders', 'sharedFolder', 'customTests']) {
        void qc.invalidateQueries({ queryKey: [root] });
      }
    },
  });
};

export const useDeleteAssignment = (classId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (assignmentId: string) => deleteAssignment(classId, assignmentId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: assignmentsKey(classId) }),
  });
};
