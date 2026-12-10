/* A mutation that runs once at a time: a second call while the first is still
   going is dropped (mutateAsync hands back the first call's promise).

   Buttons are disabled through `isPending`, but that reaches the button a
   moment after the click, so a quick double click got through: two topics,
   two quick notes, two copies of a text (QA). The guard here is set in the
   click itself. Use it for saves that create something new — an edit saved
   twice lands on the same record and needs no guard. */
import { useCallback, useRef, useState } from 'react';
import {
  useMutation,
  type DefaultError,
  type MutateOptions,
  type UseMutationOptions,
  type UseMutationResult,
} from '@tanstack/react-query';

export const useSingleFlightMutation = <
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TContext = unknown,
>(
  options: UseMutationOptions<TData, TError, TVariables, TContext>,
): UseMutationResult<TData, TError, TVariables, TContext> => {
  const mutation = useMutation(options);
  const running = useRef<Promise<TData> | null>(null);
  /* isPending as soon as the call is made, not a tick later. */
  const [started, setStarted] = useState(false);
  const { mutateAsync: run } = mutation;

  const mutateAsync = useCallback(
    (variables: TVariables, callOptions?: MutateOptions<TData, TError, TVariables, TContext>) => {
      if (running.current) return running.current;
      setStarted(true);
      const call = run(variables, callOptions).finally(() => {
        running.current = null;
        setStarted(false);
      });
      running.current = call;
      return call;
    },
    [run],
  );

  const mutate = useCallback(
    (variables: TVariables, callOptions?: MutateOptions<TData, TError, TVariables, TContext>) => {
      /* Failures are already in `error` / onError, as with plain mutate. */
      mutateAsync(variables, callOptions).catch(() => {});
    },
    [mutateAsync],
  );

  if (!started || mutation.isPending) return { ...mutation, mutate, mutateAsync };
  /* Called, but useMutation hasn't caught up yet: report it as pending. */
  return {
    ...mutation,
    mutate,
    mutateAsync,
    isPending: true,
    isIdle: false,
    status: 'pending',
  } as UseMutationResult<TData, TError, TVariables, TContext>;
};
