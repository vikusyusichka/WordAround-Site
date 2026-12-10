import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import { startCrossTabSync } from '@/lib/crossTabSync';

/* Two "tabs" joined by a stand-in for BroadcastChannel: what one posts, the
   others receive (a real channel never hands a message back to its sender). */
const hub = () => {
  const channels: FakeChannel[] = [];
  const posted: unknown[] = [];
  class FakeChannel {
    onmessage: ((event: MessageEvent) => void) | null = null;
    constructor() {
      channels.push(this);
    }
    postMessage(data: unknown) {
      posted.push(structuredClone(data));
      for (const other of channels) {
        if (other !== this) other.onmessage?.({ data: structuredClone(data) } as MessageEvent);
      }
    }
    close() {}
  }
  return { open: () => new FakeChannel() as unknown as BroadcastChannel, posted };
};

const tab = (open: () => BroadcastChannel) => {
  const qc = new QueryClient();
  startCrossTabSync(qc, open);
  return qc;
};

describe('cross-tab sync', () => {
  /* QA: a set made in one tab didn't show in the other until a reload. */
  it('invalidates in the other tab what this tab invalidated', async () => {
    const { open, posted } = hub();
    const a = tab(open);
    const b = tab(open);
    b.setQueryData(['sets', 'u1'], [{ id: 's1' }]);
    b.setQueryData(['folders', 'u1'], []);

    await a.invalidateQueries({ queryKey: ['sets', 'u1'] });

    expect(b.getQueryState(['sets', 'u1'])?.isInvalidated).toBe(true);
    expect(b.getQueryState(['folders', 'u1'])?.isInvalidated).toBe(false);
    /* Sent once: the other tab doesn't echo it back. */
    expect(posted).toHaveLength(1);
  });

  it('does not try to send a predicate', async () => {
    const { open, posted } = hub();
    const a = tab(open);
    tab(open);
    await a.invalidateQueries({ predicate: () => true });
    expect(posted).toHaveLength(0);
  });

  it('does nothing without BroadcastChannel', async () => {
    const qc = new QueryClient();
    const stop = startCrossTabSync(qc, () => null);
    qc.setQueryData(['sets', 'u1'], []);
    await qc.invalidateQueries({ queryKey: ['sets', 'u1'] });
    expect(qc.getQueryState(['sets', 'u1'])?.isInvalidated).toBe(true);
    stop();
  });
});
