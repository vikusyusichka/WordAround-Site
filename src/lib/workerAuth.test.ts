import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  env: { aiWorkerUrl: 'https://worker.test', aiWorkerSendAuth: false },
  user: null as null | { getIdToken: () => Promise<string> },
}));

vi.mock('@/lib/env', () => ({ env: state.env }));
vi.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: state.user }) }));

import { workerHeaders } from '@/lib/workerAuth';

describe('workerHeaders', () => {
  beforeEach(() => {
    state.env.aiWorkerSendAuth = false;
    state.user = { getIdToken: vi.fn().mockResolvedValue('tok') };
  });

  it('adds nothing while the flag is off, even when signed in', async () => {
    expect(await workerHeaders({ Accept: 'application/json' })).toEqual({ Accept: 'application/json' });
    expect(state.user?.getIdToken).not.toHaveBeenCalled();
  });

  it('adds the bearer token when on and signed in', async () => {
    state.env.aiWorkerSendAuth = true;
    expect(await workerHeaders({ Accept: 'application/json' })).toEqual({
      Accept: 'application/json',
      Authorization: 'Bearer tok',
    });
  });

  it('sends no token when signed out', async () => {
    state.env.aiWorkerSendAuth = true;
    state.user = null;
    expect(await workerHeaders()).toEqual({});
  });

  it('falls back to no token when refreshing it fails', async () => {
    state.env.aiWorkerSendAuth = true;
    state.user = { getIdToken: vi.fn().mockRejectedValue(new Error('offline')) };
    expect(await workerHeaders()).toEqual({});
  });
});
