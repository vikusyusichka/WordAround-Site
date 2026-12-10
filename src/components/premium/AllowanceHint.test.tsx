import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';

/* The hint reads the signed-in uid both as a hook and from getState. */
const session = vi.hoisted(() => ({
  state: { kind: 'authenticated', user: { uid: 'learner' } } as {
    kind: string;
    user?: { uid: string };
  },
}));
vi.mock('@/stores/sessionStore', () => {
  const useSessionStore = <T,>(select: (s: { state: typeof session.state }) => T): T =>
    select({ state: session.state });
  useSessionStore.getState = () => ({ state: session.state });
  return { useSessionStore };
});

const { AllowanceHint } = await import('@/components/premium/AllowanceHint');
const { countAI, usePremiumStore } = await import('@/stores/premiumStore');

beforeEach(() => {
  localStorage.clear();
  session.state = { kind: 'authenticated', user: { uid: 'learner' } };
  usePremiumStore.setState({ premiumAccounts: [], usage: {}, prompt: null });
});

describe('AllowanceHint', () => {
  it('says how many free AI actions are left today', () => {
    countAI('ai');
    countAI('ai');
    render(<AllowanceHint kind="ai" />);
    expect(screen.getByText('Free AI actions left today: 3 of 5')).toBeInTheDocument();
  });

  it('says when a used-up allowance comes back, and how long that is', () => {
    /* 18:48 local: the allowance is back at midnight, 5 h 12 min away. The
       clock itself is written the browser's way ("12:00 AM" in English). */
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 18, 48));
    try {
      countAI('conversation');
      render(<AllowanceHint kind="conversation" />);
      expect(
        screen.getByText(/^Free AI conversations and debates left today: 0 of 1 · renews at .+, in 5 h 12 min$/),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('names the length limit for transcriptions', () => {
    render(<AllowanceHint kind="transcription" />);
    expect(
      screen.getByText('Free transcriptions left this week: 1 of 1 (files up to 3 min)'),
    ).toBeInTheDocument();
  });

  it('explains why story chapters past the free ones count', () => {
    render(<AllowanceHint kind="ai" textKey="premium.hint.storyChapters" />);
    expect(
      screen.getByText(
        'The first 5 chapters are free; each one after that uses an AI action. Left today: 5 of 5',
      ),
    ).toBeInTheDocument();
  });

  it('shows nothing on Premium', () => {
    usePremiumStore.getState().setPremium('learner', true);
    const { container } = render(<AllowanceHint kind="ai" />);
    expect(container).toBeEmptyDOMElement();
  });
});
