import { describe, expect, it } from 'vitest';

import type { CustomTestAttempt } from '@/lib/customTests/customTestStorage';
import type { CustomTest } from '@/lib/customTests/model';

import type { ExamAttempt } from './examStorage';
import { itemStatusDocId, statusAfterOpen } from './examStorage';
import type { OfficialTest } from './officialTests';
import {
  itemStatus,
  latestAttemptByTest,
  latestOwnScore,
  latestSkillScore,
  officialItemsForSkill,
  officialProgress,
  officialResults,
  ownProgress,
  ownResults,
  ownTestsForExam,
  ownTestsForSkill,
  parseView,
} from './overview';
import { DELE } from './specs/dele';
import { IELTS } from './specs/ielts';
import { isExamSkill, skillFormat, variantSkills } from './skills';

const academic = IELTS.variants.find((v) => v.id === 'academic')!;
const general = IELTS.variants.find((v) => v.id === 'general')!;

const official = (over: Partial<OfficialTest>): OfficialTest => ({
  id: 'x',
  examId: 'ielts',
  variantIds: [],
  skill: 'reading',
  kind: 'sample',
  title: 'T',
  description: '',
  year: null,
  owner: 'ielts.org',
  sourceUrl: 'https://ielts.org',
  links: [{ kind: 'online', label: 'Go', url: 'https://ielts.org/t' }],
  ...over,
});

const attempt = (over: Partial<ExamAttempt>): ExamAttempt => ({
  id: 'a',
  examId: 'ielts',
  variantId: 'academic',
  mode: 'official',
  createdAt: 1,
  durationSeconds: 0,
  sectionScores: {},
  ...over,
});

const ownTest = (over: Partial<CustomTest>): CustomTest => ({
  id: 't',
  ownerId: 'u',
  ownerName: '',
  title: 'Test',
  description: '',
  languageId: 'english',
  timeLimitMinutes: null,
  sections: [],
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

const ownAttempt = (over: Partial<CustomTestAttempt>): CustomTestAttempt => ({
  id: 'oa',
  testId: 't',
  testTitle: 'Test',
  userId: 'u',
  userName: '',
  createdAt: 1,
  durationSeconds: 0,
  timedOut: false,
  correct: 0,
  total: 0,
  percent: 50,
  sections: [],
  ...over,
});

describe('skills', () => {
  it('takes the format of each skill from the variant', () => {
    expect(skillFormat(academic, 'listening')).toEqual({ minutes: 30, questions: 40, tasks: 4 });
    expect(skillFormat(general, 'reading')).toEqual({ minutes: 60, questions: 40, tasks: 3 });
    expect(skillFormat(academic, 'writing')).toMatchObject({ questions: 0, tasks: 2 });
  });

  it('orders the tiles Reading, Writing, Listening, Speaking', () => {
    expect(variantSkills(academic)).toEqual(['reading', 'writing', 'listening', 'speaking']);
    expect(variantSkills(DELE.variants[0])).toHaveLength(4);
  });

  it('recognises skills', () => {
    expect(isExamSkill('reading')).toBe(true);
    expect(isExamSkill('mixed')).toBe(false);
    expect(isExamSkill(undefined)).toBe(false);
  });
});

describe('view', () => {
  it('defaults to General', () => {
    expect(parseView('own')).toBe('own');
    expect(parseView('general')).toBeUndefined();
    expect(parseView('nonsense')).toBeUndefined();
  });
});

describe('official items', () => {
  const tests = [
    official({ id: 's1', kind: 'sample' }),
    official({ id: 'f1', kind: 'full' }),
    official({ id: 'w1', skill: 'writing' }),
    official({ id: 'whole', skill: null, kind: 'full' }),
    official({ id: 'gt', variantIds: ['general'] }),
  ];

  it('lists a skill’s items for the variant, full tests first', () => {
    expect(officialItemsForSkill('ielts', 'academic', 'reading', tests).map((t) => t.id)).toEqual([
      'whole',
      'f1',
      's1',
    ]);
    expect(officialItemsForSkill('ielts', 'general', 'reading', tests).map((t) => t.id)).toContain('gt');
  });

  it('counts only Done items as progress', () => {
    const items = officialItemsForSkill('ielts', 'academic', 'reading', tests);
    expect(officialProgress(items, { f1: 'done', s1: 'opened', w1: 'done' })).toEqual({ done: 1, total: 3 });
    expect(officialProgress(items, undefined)).toEqual({ done: 0, total: 3 });
  });

  it('reads a missing status as not started', () => {
    expect(itemStatus({ a: 'opened' }, 'a')).toBe('opened');
    expect(itemStatus({}, 'b')).toBe('notStarted');
  });

  it('never takes an item back from Done when it is opened again', () => {
    expect(statusAfterOpen(undefined)).toBe('opened');
    expect(statusAfterOpen('opened')).toBe('opened');
    expect(statusAfterOpen('done')).toBe('done');
  });

  it('keeps document ids a single path segment', () => {
    expect(itemStatusDocId('ielts-full-reading-academic')).toBe('ielts-full-reading-academic');
    expect(itemStatusDocId('a/b')).toBe('a_b');
  });
});

describe('official results', () => {
  const attempts = [
    attempt({ id: 'old', createdAt: 1, sectionScores: { reading: 6 } }),
    attempt({
      id: 'full',
      createdAt: 3,
      label: 'Mock 1',
      sectionScores: { listening: 7, reading: 6.5, writing: 6, speaking: 6.5 },
      result: { kind: 'band', overall: 6.5 },
    }),
    attempt({ id: 'partial', createdAt: 2, sectionScores: { listening: 7.5, writing: 6 } }),
    attempt({ id: 'gt', variantId: 'general', createdAt: 4, sectionScores: { reading: 8 } }),
  ];

  it('gives the newest band per skill in the variant', () => {
    expect(latestSkillScore(attempts, academic, 'reading')).toBe('6.5');
    expect(latestSkillScore(attempts, academic, 'listening')).toBe('7.0');
    expect(latestSkillScore(attempts, general, 'reading')).toBe('8.0');
    expect(latestSkillScore([], academic, 'speaking')).toBeNull();
  });

  it('lists a full result as Overall and a partial one per section, newest first', () => {
    const rows = officialResults(attempts, academic);
    expect(rows.map((r) => [r.key, r.skill, r.label])).toEqual([
      ['full', null, '6.5'],
      ['partial:listening', 'listening', '7.5'],
      ['partial:writing', 'writing', '6.0'],
      ['old:reading', 'reading', '6.0'],
    ]);
    expect(rows[0]).toMatchObject({ title: 'Mock 1', max: 9 });
    expect(rows[1].title).toBeNull();
  });
});

describe('own tests', () => {
  const tests = [
    ownTest({ id: 'r', exam: 'ielts', skill: 'reading' }),
    ownTest({ id: 'm', exam: 'ielts', skill: null }),
    ownTest({ id: 'legacy' }),
    ownTest({ id: 'legacy-es', languageId: 'spanish' }),
    ownTest({ id: 'none', exam: null }),
    ownTest({ id: 'dele', exam: 'dele', skill: 'reading' }),
  ];

  it('belong to an exam when made for it, or older ones in its language', () => {
    expect(ownTestsForExam(tests, IELTS).map((t) => t.id)).toEqual(['r', 'm', 'legacy']);
    expect(ownTestsForExam(tests, DELE).map((t) => t.id)).toEqual(['legacy-es', 'dele']);
  });

  it('puts tests without a skill under Mixed', () => {
    const mine = ownTestsForExam(tests, IELTS);
    expect(ownTestsForSkill(mine, 'reading').map((t) => t.id)).toEqual(['r']);
    expect(ownTestsForSkill(mine, null).map((t) => t.id)).toEqual(['m', 'legacy']);
  });

  it('counts a test as done once it has an attempt, and shows the newest score', () => {
    const latest = latestAttemptByTest([
      ownAttempt({ id: '1', testId: 'r', createdAt: 1, percent: 40 }),
      ownAttempt({ id: '2', testId: 'r', createdAt: 5, percent: 80 }),
      ownAttempt({ id: '3', testId: 'other', createdAt: 9, percent: 10 }),
    ]);
    const reading = ownTestsForSkill(tests, 'reading');
    expect(latest.get('r')?.percent).toBe(80);
    expect(ownProgress(reading, latest)).toEqual({ done: 1, total: 2 });
    expect(latestOwnScore(reading, latest)).toBe('80%');
    expect(latestOwnScore([], latest)).toBeNull();
  });

  it('lists only attempts at this exam’s tests', () => {
    const rows = ownResults(
      [
        ownAttempt({ id: '1', testId: 'r', createdAt: 1, percent: 40 }),
        ownAttempt({ id: '2', testId: 'dele', createdAt: 2 }),
        ownAttempt({ id: '3', testId: 'm', createdAt: 3, percent: 90 }),
      ],
      ownTestsForExam(tests, IELTS),
    );
    expect(rows.map((r) => [r.key, r.skill, r.label, r.max])).toEqual([
      ['3', null, '90%', 100],
      ['1', 'reading', '40%', 100],
    ]);
  });
});
