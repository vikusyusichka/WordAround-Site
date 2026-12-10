/* QA: with the day's free AI actions used up, "Generate topic" seemed to do
   nothing. The limit dialog opens, and the page now says why as well. */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  allowAI: vi.fn(() => false),
  generateSuggestedTask: vi.fn(),
}));

vi.mock('@/stores/premiumStore', () => ({
  allowAI: mocks.allowAI,
  countAI: vi.fn(),
  hasAIAllowance: vi.fn(() => false),
}));
vi.mock('@/lib/essayService', () => ({
  generateSuggestedTask: mocks.generateSuggestedTask,
  generateCustomTopicTask: vi.fn(),
}));

import '@/lib/i18n';
import { useEssaySession } from './useEssaySession';

describe('useEssaySession.generateTopic', () => {
  it('says the free AI actions are used up instead of doing nothing', async () => {
    const { result } = renderHook(() => useEssaySession());
    await act(async () => {
      await result.current.generateTopic('suggested');
    });
    expect(mocks.allowAI).toHaveBeenCalledWith('ai');
    expect(mocks.generateSuggestedTask).not.toHaveBeenCalled();
    expect(result.current.state.generationError).toBe("Today's free AI actions are used up");
    expect(result.current.state.isGenerating).toBe(false);
  });
});
