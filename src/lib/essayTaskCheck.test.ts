import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildTaskCheckPrompt,
  checkTaskPoints,
  MAX_TASK_POINTS,
  missingPoints,
  sanitizeTaskPoints,
  type TaskCheckArgs,
} from './essayTaskCheck';

const generateJSON = vi.hoisted(() => vi.fn());
vi.mock('@/lib/aiClient', () => ({ generateJSON }));

const args: TaskCheckArgs = {
  language: { id: 'english', title: 'English', shortTitle: 'EN' },
  level: 'B1',
  topicTitle: 'Smartphones in everyday life',
  task: 'Describe one advantage and one disadvantage, and give your own opinion.',
  essayText: 'One advantage is contact with family. One disadvantage is lost time.',
};

beforeEach(() => {
  generateJSON.mockReset();
});

describe('buildTaskCheckPrompt', () => {
  it('gives the model the task, the essay, the language and the level', () => {
    const prompt = buildTaskCheckPrompt(args);
    expect(prompt).toContain(args.task);
    expect(prompt).toContain(args.essayText);
    expect(prompt).toContain('Writing language: English. Learner CEFR level: B1.');
    expect(prompt).toContain('"covered"');
  });

  it('keeps a very long essay to a sane size', () => {
    const prompt = buildTaskCheckPrompt({ ...args, essayText: 'word '.repeat(5000) });
    expect(prompt.length).toBeLessThan(6000);
  });
});

describe('sanitizeTaskPoints', () => {
  it('keeps well-formed points and reads "true"/"false" strings', () => {
    expect(
      sanitizeTaskPoints({
        points: [
          { point: ' Describe one advantage ', covered: true },
          { point: 'Give your own opinion', covered: 'false' },
        ],
      }),
    ).toEqual([
      { point: 'Describe one advantage', covered: true },
      { point: 'Give your own opinion', covered: false },
    ]);
  });

  it('drops points it cannot read instead of guessing', () => {
    expect(
      sanitizeTaskPoints({
        points: [
          { point: '', covered: false },
          { point: 'No verdict' },
          { point: 'Odd verdict', covered: 'maybe' },
          'just text',
          null,
          { point: 'Fine', covered: false },
        ],
      }),
    ).toEqual([{ point: 'Fine', covered: false }]);
  });

  it(`keeps at most ${MAX_TASK_POINTS} points`, () => {
    const points = Array.from({ length: 8 }, (_, i) => ({ point: `Point ${i}`, covered: true }));
    expect(sanitizeTaskPoints({ points })).toHaveLength(MAX_TASK_POINTS);
  });

  it('throws when there is no list at all', () => {
    expect(() => sanitizeTaskPoints({})).toThrow();
    expect(() => sanitizeTaskPoints(null)).toThrow();
  });
});

describe('checkTaskPoints', () => {
  it('asks the essay_scoring task and returns the cleaned points', async () => {
    generateJSON.mockResolvedValue({
      points: [{ point: 'Give your own opinion', covered: false }],
    });
    const signal = new AbortController().signal;
    await expect(checkTaskPoints(args, signal)).resolves.toEqual([
      { point: 'Give your own opinion', covered: false },
    ]);
    expect(generateJSON).toHaveBeenCalledWith(
      expect.objectContaining({
        task: 'essay_scoring',
        prompt: expect.stringContaining(args.task),
      }),
      signal,
    );
  });

  it('passes an AI failure on to the caller', async () => {
    generateJSON.mockRejectedValue(new Error('down'));
    await expect(checkTaskPoints(args)).rejects.toThrow('down');
  });
});

describe('missingPoints', () => {
  it('lists only what a checked essay leaves out', () => {
    expect(
      missingPoints({
        status: 'checked',
        points: [
          { point: 'Advantage', covered: true },
          { point: 'Opinion', covered: false },
        ],
      }),
    ).toEqual(['Opinion']);
    expect(missingPoints({ status: 'unchecked', reason: 'failed' })).toEqual([]);
    expect(missingPoints(null)).toEqual([]);
  });
});
