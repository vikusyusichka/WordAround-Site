import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/aiClient', () => ({
  generateJSON: vi.fn(),
}));

const { generateJSON } = await import('@/lib/aiClient');
const { generateSuggestedTask, generateCustomTopicTask, generateHint } = await import('./essayService');
const { ESSAY_LANGUAGES } = await import('./essayTypes');

const english = ESSAY_LANGUAGES[0];

const rawTopic = (title: string) => ({
  title,
  task: 'Write about it.',
  detectedLevel: 'B1',
  estimatedTimeMinutes: 12,
  wordLimitMin: 90,
  wordLimitMax: 150,
  quickTips: ['A', 'B', 'C'],
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('generateSuggestedTask', () => {
  it('calls the AI once when the returned title is not in the avoid list', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce(rawTopic('A new hobby'));
    const out = await generateSuggestedTask(english, ['Old topic'], 'B1');
    expect(out.title).toBe('A new hobby');
    expect(generateJSON).toHaveBeenCalledTimes(1);
  });

  it('retries once with the duplicate added to the avoid list', async () => {
    vi.mocked(generateJSON)
      .mockResolvedValueOnce(rawTopic('Space travel'))
      .mockResolvedValueOnce(rawTopic('Ocean life'));

    const out = await generateSuggestedTask(english, ['space travel'], 'B1'); // case-insensitive
    expect(out.title).toBe('Ocean life');
    expect(generateJSON).toHaveBeenCalledTimes(2);

    // Second call must include the first-attempt title in its prompt.
    const secondPrompt = vi.mocked(generateJSON).mock.calls[1][0].prompt;
    expect(secondPrompt).toContain('Space travel');
  });

  it('sanitizes the response (missing tips get filled)', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce({
      title: 'X',
      task: 'Y',
      detectedLevel: 'B1',
      estimatedTimeMinutes: 12,
      wordLimitMin: 90,
      wordLimitMax: 150,
      quickTips: [],
    });
    const out = await generateSuggestedTask(english, [], 'B1');
    expect(out.quickTips).toHaveLength(3);
  });

  it('writes for the picked level and keeps it, whatever the AI answers', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce({ ...rawTopic('X'), detectedLevel: 'A2' });
    const out = await generateSuggestedTask(english, [], 'C1');
    expect(out.detectedLevel).toBe('C1');
    expect(vi.mocked(generateJSON).mock.calls[0][0].prompt).toContain('CEFR level is C1');
  });

  /* QA: a Spanish A1 task asked a beginner for at least 90 words. */
  it('asks for the level’s own length and keeps it, whatever the AI answers', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce({ ...rawTopic('X'), wordLimitMin: 90, wordLimitMax: 150 });
    const out = await generateSuggestedTask(english, [], 'A1');
    expect(out.wordLimitMin).toBe(30);
    expect(out.wordLimitMax).toBe(60);
    expect(vi.mocked(generateJSON).mock.calls[0][0].prompt).toContain('"wordLimitMin" to 30');
  });
});

describe('generateCustomTopicTask', () => {
  it('passes the seed topic and language to the prompt', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce(rawTopic('Robots at home'));
    await generateCustomTopicTask('robots', english, 'B1');
    const prompt = vi.mocked(generateJSON).mock.calls[0][0].prompt;
    expect(prompt).toContain('"robots"');
    expect(prompt).toContain('English');
  });

  it('does not retry — one call only', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce(rawTopic('X'));
    await generateCustomTopicTask('anything', english, 'B1');
    expect(generateJSON).toHaveBeenCalledTimes(1);
  });

  it('keeps the picked level, whatever the AI answers', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce({ ...rawTopic('X'), detectedLevel: 'B2' });
    const out = await generateCustomTopicTask('anything', english, 'A1');
    expect(out.detectedLevel).toBe('A1');
  });
});

describe('generateHint', () => {
  const hintArgs = {
    language: english,
    level: 'B1' as const,
    topicTitle: 'A rainy day',
    task: 'Write about a memorable rainy day.',
    essayText: 'Yesterday it was raining.',
    previousHints: [],
  };

  it('uses the essay_hints task and sanitizes the response', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce({
      text: 'Try describing your feelings with clear sensory details in one sentence.',
      category: 'content',
    });
    const hint = await generateHint(hintArgs);
    // 12-word cap: sanitizeHint slices to 12 words.
    expect(hint.text.split(' ').length).toBeLessThanOrEqual(12);
    expect(hint.category).toBe('content');
    const call = vi.mocked(generateJSON).mock.calls[0][0];
    expect(call.task).toBe('essay_hints');
    expect(call.prompt).toContain('Yesterday it was raining.');
  });

  it("falls back to the iOS-verbatim structure hint when the AI repeats a previous one", async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce({
      text: 'Describe the weather clearly.',
      category: 'content',
    });
    const hint = await generateHint({
      ...hintArgs,
      previousHints: ['describe the WEATHER clearly.'],
    });
    expect(hint.text).toBe('Add one clear supporting example.');
    expect(hint.category).toBe('structure');
  });

  it('validates unknown categories → falls back to content', async () => {
    vi.mocked(generateJSON).mockResolvedValueOnce({ text: 'Some tip.', category: 'nonsense' });
    const hint = await generateHint(hintArgs);
    expect(hint.category).toBe('content');
  });
});
