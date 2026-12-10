import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { useSingleFlightMutation } from '@/hooks/useSingleFlightMutation';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

/* A save that waits until the test lets it finish. */
const deferredSave = () => {
  let finish: (value: string) => void = () => {};
  const save = vi.fn(
    (name: string) =>
      new Promise<string>((resolve) => {
        finish = () => resolve(name);
      }),
  );
  return { save, finish: (value = '') => finish(value) };
};

describe('useSingleFlightMutation', () => {
  /* QA: a double click on Save made two topics / two notes / two texts. */
  it('runs a double click once, and is pending from the click itself', async () => {
    const { save, finish } = deferredSave();
    const { result } = renderHook(() => useSingleFlightMutation({ mutationFn: save }), { wrapper });

    act(() => {
      result.current.mutate('first');
      result.current.mutate('second');
    });
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][0]).toBe('first');

    await act(async () => finish());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    /* Done: the next save runs again. */
    act(() => result.current.mutate('third'));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  });

  it('hands a second mutateAsync the first call’s result', async () => {
    const { save, finish } = deferredSave();
    const { result } = renderHook(() => useSingleFlightMutation({ mutationFn: save }), { wrapper });

    let a!: Promise<string>;
    let b!: Promise<string>;
    act(() => {
      a = result.current.mutateAsync('topic');
      b = result.current.mutateAsync('topic again');
    });
    await waitFor(() => expect(save).toHaveBeenCalled());
    await act(async () => finish());
    await expect(a).resolves.toBe('topic');
    await expect(b).resolves.toBe('topic');
    expect(save).toHaveBeenCalledOnce();
  });

  it('lets the next save through after a failure', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('ok');
    const { result } = renderHook(() => useSingleFlightMutation({ mutationFn: save }), { wrapper });

    act(() => result.current.mutate(undefined));
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => result.current.mutate(undefined));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(save).toHaveBeenCalledTimes(2);
  });
});
