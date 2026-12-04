/* Exam prep data hooks (TanStack Query), same pattern as useSets. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUid } from '@/hooks/useUid';
import { logActivity } from '@/lib/activity/activityStore';
import { findExam } from '@/lib/exams/registry';
import {
  fetchAttempts,
  fetchGoal,
  fetchItemStatuses,
  saveAttempt,
  saveGoal,
  saveItemStatus,
  type ExamAttempt,
  type ExamGoal,
  type ExamItemStatus,
  type ItemStatusMap,
} from '@/lib/exams/examStorage';

export const attemptsKey = (uid: string | null, examId: string) => ['examAttempts', uid, examId] as const;
const goalKey = (uid: string | null, examId: string) => ['examGoal', uid, examId] as const;
const itemStatusKey = (uid: string | null, examId: string) => ['examItemStatus', uid, examId] as const;

export const useExamAttempts = (examId: string) => {
  const uid = useUid();
  return useQuery({
    queryKey: attemptsKey(uid, examId),
    queryFn: () => fetchAttempts(uid as string, examId),
    enabled: !!uid,
    retry: 1,
  });
};

export const useSaveAttempt = () => {
  const uid = useUid();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (attempt: ExamAttempt) => {
      const result = attempt.result;
      const name = findExam(attempt.examId)?.name ?? attempt.examId;
      const detail = attempt.label ?? attempt.taskTitle;
      logActivity({
        kind: 'exam',
        mode: attempt.mode,
        refId: attempt.examId,
        title: detail ? `${name} · ${detail}` : name,
        durationSec: attempt.durationSeconds,
        ...(result?.kind === 'band' ? { band: result.overall } : {}),
        ...(result?.kind === 'groups' ? { points: result.total, passed: result.passed } : {}),
      });
      return saveAttempt(uid as string, attempt);
    },
    onSuccess: (_data, attempt) => {
      queryClient.setQueryData<ExamAttempt[]>(attemptsKey(uid, attempt.examId), (old) => [attempt, ...(old ?? [])]);
    },
  });
};

export const useExamGoal = (examId: string) => {
  const uid = useUid();
  return useQuery({
    queryKey: goalKey(uid, examId),
    queryFn: () => fetchGoal(uid as string, examId),
    enabled: !!uid,
    retry: 1,
  });
};

export const useSaveGoal = () => {
  const uid = useUid();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (goal: ExamGoal) => saveGoal(uid as string, goal),
    onSuccess: (_data, goal) => queryClient.setQueryData(goalKey(uid, goal.examId), goal),
  });
};

/** Which official items the learner opened or finished, by catalog id. */
export const useItemStatuses = (examId: string) => {
  const uid = useUid();
  return useQuery({
    queryKey: itemStatusKey(uid, examId),
    queryFn: () => fetchItemStatuses(uid as string, examId),
    enabled: !!uid,
    retry: 1,
  });
};

/* Optimistic: the chip changes as the official site opens, and goes back if
   the write fails. */
export const useSetItemStatus = () => {
  const uid = useUid();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (item: ExamItemStatus) => saveItemStatus(uid as string, item),
    onMutate: (item) => {
      const key = itemStatusKey(uid, item.examId);
      const previous = queryClient.getQueryData<ItemStatusMap>(key);
      queryClient.setQueryData<ItemStatusMap>(key, { ...(previous ?? {}), [item.itemId]: item.status });
      return { previous };
    },
    onError: (_error, item, context) => {
      /* `undefined` would be ignored by setQueryData and leave the guess. */
      queryClient.setQueryData<ItemStatusMap>(itemStatusKey(uid, item.examId), context?.previous ?? {});
    },
  });
};
