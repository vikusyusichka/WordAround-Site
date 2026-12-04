/* Classes from both sides: the ones I teach, the ones I'm in, a class's
   roster, a join code, and every change to them. All keys start with
   'classes', so any change refreshes everything class-shaped at once. */
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUid } from '@/hooks/useUid';
import * as classService from '@/lib/classes/classService';
import {
  sortClasses,
  sortMemberships,
  type ClassInfo,
  type ClassInvite,
  type ClassMembership,
} from '@/lib/classes/model';

export const CLASSES_QUERY_ROOT = 'classes';

export const classKeys = {
  teaching: (uid: string | null) => [CLASSES_QUERY_ROOT, 'teaching', uid] as const,
  memberships: (uid: string | null) => [CLASSES_QUERY_ROOT, 'memberships', uid] as const,
  detail: (classId: string) => [CLASSES_QUERY_ROOT, 'detail', classId] as const,
  members: (classId: string) => [CLASSES_QUERY_ROOT, 'members', classId] as const,
  invite: (code: string) => [CLASSES_QUERY_ROOT, 'invite', code] as const,
};

/* Not awaited: the screen moves on (to the new class, back to the list after
   deleting one) straight away, and the lists catch up behind it. */
const useRefreshClasses = () => {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: [CLASSES_QUERY_ROOT] });
  };
};

/** The classes I teach, newest first. */
export const useTeachingClasses = () => {
  const uid = useUid();
  return useQuery({
    queryKey: classKeys.teaching(uid),
    queryFn: async () => sortClasses(await classService.fetchTeachingClasses(uid as string)),
    enabled: !!uid,
  });
};

/** The classes I'm in, most recently joined first. */
export const useMyMemberships = () => {
  const uid = useUid();
  return useQuery({
    queryKey: classKeys.memberships(uid),
    queryFn: async () => sortMemberships(await classService.fetchMemberships(uid as string)),
    enabled: !!uid,
  });
};

/** A class, for its teacher or a student in it; null when it isn't there for me. */
export const useClassDetail = (classId: string) =>
  useQuery({
    queryKey: classKeys.detail(classId),
    queryFn: () => classService.fetchClass(classId),
    enabled: classId.length > 0,
  });

/** A class's roster. Only its teacher can read it. */
export const useClassMembers = (classId: string, enabled = true) =>
  useQuery({
    queryKey: classKeys.members(classId),
    queryFn: () => classService.fetchMembers(classId),
    enabled: enabled && classId.length > 0,
  });

/** How many students each of my classes has; undefined while unknown. */
export const useMemberCounts = (classIds: string[]): Map<string, number | undefined> => {
  const results = useQueries({
    queries: classIds.map((id) => ({
      queryKey: classKeys.members(id),
      queryFn: () => classService.fetchMembers(id),
    })),
  });
  return new Map(classIds.map((id, i) => [id, results[i]?.data?.length]));
};

/** What a join code leads to; null when no class has it. */
export const useClassInvite = (code: string, enabled = true) =>
  useQuery({
    queryKey: classKeys.invite(code),
    queryFn: () => classService.fetchInvite(code),
    enabled: enabled && code.length > 0,
  });

// MARK: - Changes

export const useCreateClass = () => {
  const uid = useUid();
  const refresh = useRefreshClasses();
  return useMutation({
    mutationFn: ({ name, teacherName }: { name: string; teacherName: string }) =>
      classService.createClass({ uid: uid as string, teacherName }, name),
    onSuccess: refresh,
  });
};

export const useUpdateClass = () => {
  const refresh = useRefreshClasses();
  return useMutation({
    mutationFn: ({ cls, name, teacherName }: { cls: ClassInfo; name: string; teacherName: string }) =>
      classService.updateClass(cls, { name, teacherName }),
    onSuccess: refresh,
  });
};

export const useReplaceClassCode = () => {
  const refresh = useRefreshClasses();
  return useMutation({
    mutationFn: (cls: ClassInfo) => classService.replaceClassCode(cls),
    onSuccess: refresh,
  });
};

/** `otherClassIds`: the teacher's other classes, so a student still in one of
    them keeps sharing their stats with this teacher. */
export const useRemoveStudent = () => {
  const refresh = useRefreshClasses();
  return useMutation({
    mutationFn: ({ cls, studentUid, otherClassIds }: { cls: ClassInfo; studentUid: string; otherClassIds: string[] }) =>
      classService.removeStudent(cls, studentUid, otherClassIds),
    onSuccess: refresh,
  });
};

export const useDeleteClass = () => {
  const refresh = useRefreshClasses();
  return useMutation({
    mutationFn: ({ cls, otherClassIds }: { cls: ClassInfo; otherClassIds: string[] }) =>
      classService.deleteClass(cls, otherClassIds),
    onSuccess: refresh,
  });
};

export const useJoinClass = () => {
  const uid = useUid();
  const refresh = useRefreshClasses();
  return useMutation({
    mutationFn: ({ invite, name }: { invite: ClassInvite; name: string }) =>
      classService.joinClass(invite, { uid: uid as string, name }),
    onSuccess: refresh,
  });
};

/** `memberships`: all my classes, so the teacher keeps the consent of another
    of their classes I'm still in. */
export const useLeaveClass = () => {
  const uid = useUid();
  const refresh = useRefreshClasses();
  return useMutation({
    mutationFn: ({ membership, memberships }: { membership: ClassMembership; memberships: ClassMembership[] }) =>
      classService.leaveClass(uid as string, membership, memberships),
    onSuccess: refresh,
  });
};
