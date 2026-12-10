import { describe, expect, it } from 'vitest';

import type { GrammarIssue } from './essayTypes';
import {
  MISSING_POINT_TOTAL_CAP,
  normalizedWords,
  relevanceCapFor,
  sameWordFamily,
  scoreEssay,
  topicProfileFor,
  topicWordsFor,
} from './essayScoring';

describe('topicWordsFor', () => {
  it('splits the topic words into used (in any form) and not used', () => {
    const { found, missing } = topicWordsFor('We travelled to a big city and visited a museum.', 'My best trip');
    expect(found).toEqual(expect.arrayContaining(['travel', 'visited', 'city', 'museum']));
    expect(missing).toEqual(expect.arrayContaining(['trip', 'journey', 'hotel']));
    expect(found).not.toContain('because'); // task words are not topic words
  });

  it('uses the title words for a topic outside the known list', () => {
    expect(topicWordsFor('Machines help scientists.', 'Robotics research')).toEqual({
      found: [],
      missing: ['robotics', 'research'],
    });
  });
});

describe('relevanceCapFor', () => {
  it('matches the limits scoreEssay applies', () => {
    expect(relevanceCapFor(10)).toEqual({ cap: 42, below: 25 });
    expect(relevanceCapFor(41)).toEqual({ cap: 58, below: 45 });
    expect(relevanceCapFor(59)).toEqual({ cap: 72, below: 60 });
    expect(relevanceCapFor(60)).toBeNull();
  });
});

const noIssues: GrammarIssue[] = [];

const baseInput = (overrides: Partial<Parameters<typeof scoreEssay>[0]> = {}) => ({
  text: '',
  topic: 'General',
  wordLimitMin: 90,
  wordLimitMax: 150,
  grammarIssues: noIssues,
  usedHints: 0,
  usedTranslations: 0,
  usedSynonyms: 0,
  difficulty: 'B1' as const,
  ...overrides,
});

describe('normalizedWords', () => {
  it('lowercases + splits on any non-letter', () => {
    expect(normalizedWords('Hello, world! 123 foo')).toEqual(['hello', 'world', 'foo']);
  });

  it('empty input → empty array', () => {
    expect(normalizedWords('   ')).toEqual([]);
  });

  it('handles Cyrillic letters as letters', () => {
    expect(normalizedWords('Моє хобі — читати')).toEqual(['моє', 'хобі', 'читати']);
  });
});

describe('topicProfileFor', () => {
  it('matches known topic by substring', () => {
    const p = topicProfileFor('My favorite season');
    expect(p.requiredKeywords.has('season')).toBe(true);
  });

  it('matches whole words and plurals, not parts of other words', () => {
    expect(topicProfileFor('Rainy days').requiredKeywords.has('morning')).toBe(true);
    expect(topicProfileFor('Two cities').requiredKeywords.has('street')).toBe(true);
    for (const title of ['Smartphones in everyday life', 'Electricity at home', 'Your personality']) {
      expect(topicProfileFor(title).supportingKeywords.size).toBe(0);
    }
  });

  it('falls back to title long-word set for unknown topics', () => {
    const p = topicProfileFor('Robotics research');
    expect(p.requiredKeywords.has('robotics')).toBe(true);
    expect(p.requiredKeywords.has('research')).toBe(true);
    expect(p.supportingKeywords.size).toBe(0);
  });
});

describe('scoreEssay', () => {
  it('empty text scores everything at 0 except independence=100', () => {
    const s = scoreEssay(baseInput({ text: '' }));
    expect(s.grammar).toBe(0);
    expect(s.vocabulary).toBe(0);
    expect(s.length).toBe(0);
    expect(s.relevance).toBe(0);
    expect(s.independence).toBe(100);
    expect(s.total).toBeLessThan(20);
  });

  it('perfect essay on a known topic scores high', () => {
    const text = [
      'My favorite season is spring. During spring the weather becomes warm and sunny.',
      'I like spring because I can spend time outside with my friends.',
      'For example, we usually go to the park after lunch and play games.',
      'On the other hand, summer is too hot for me and winter is too cold.',
      'Autumn is beautiful, however, the rainy weather sometimes stops our activities.',
      'Therefore, spring is truly my favorite season because temperature is perfect.',
      'I also like the flowers, colors, and gentle wind that spring brings every year.',
      'Finally, spring makes me feel happy and inspired to try new activities outside.',
      'In my opinion, no other season can match the joy that spring brings to everyone.',
      'I hope this small essay explains clearly why spring is truly my favorite season.',
    ].join(' ');
    const s = scoreEssay(baseInput({ text, topic: 'My favorite season' }));
    expect(s.total).toBeGreaterThanOrEqual(70);
    expect(s.grammar).toBe(100);
    expect(s.relevance).toBeGreaterThanOrEqual(60);
    expect(['B1', 'B2', 'C1']).toContain(s.cefrLevel);
    expect(['Good', 'Very good', 'Excellent']).toContain(s.qualityLabel);
  });

  /* QA: an on-topic essay that wrote "smartphone" under the title
     "Smartphones…" scored relevance 28, total 58 and level A1. */
  it('counts other forms of the topic words as on topic', () => {
    const text = [
      'I use my smartphone every day because it helps me study and talk to my family.',
      'However, a smartphone can also take too much of my time in the evening.',
      'In my opinion, phones are useful when we use them with care.',
    ].join(' ');
    const s = scoreEssay(baseInput({ text, topic: 'Smartphones in our lives' }));
    expect(s.relevance).toBe(100);
    expect(s.cefrLevel).not.toBe('A1');

    const parks = 'City parks are green and quiet. Children play there and old people walk.';
    expect(scoreEssay(baseInput({ text: parks, topic: 'Smartphones in our lives' })).relevance).toBe(0);
  });

  it('an AI topic: half of the title words make it fully on topic', () => {
    const topic = 'The best way to spend a weekend'; // best, spend, weekend
    const one = scoreEssay(baseInput({ text: 'My weekend is calm and I read books.', topic }));
    const two = scoreEssay(baseInput({ text: 'I spend my weekends at home and read.', topic }));
    expect(one.relevance).toBe(50);
    expect(two.relevance).toBe(100);
  });

  it('a title with no word to look for neither helps nor caps', () => {
    const s = scoreEssay(baseInput({ text: 'I like to paint and draw.', topic: 'Art' }));
    expect(s.relevance).toBe(60);
  });

  it('word families: plural and case endings, not unrelated words', () => {
    expect(sameWordFamily('smartphone', 'smartphones')).toBe(true);
    expect(sameWordFamily('friends', 'friend')).toBe(true);
    expect(sameWordFamily('смартфонів', 'смартфон')).toBe(true);
    expect(sameWordFamily('word', 'work')).toBe(false);
    expect(sameWordFamily('park', 'parents')).toBe(false);
    expect(sameWordFamily('car', 'cars')).toBe(false);
  });

  /* QA round 8: the same essay with and without the opinion the task asked
     for both scored 95/100, relevance 100. */
  describe('task points', () => {
    const topic = 'Smartphones in everyday life';
    const text = [
      'Smartphones are a big part of everyday life today. Almost everyone has one, and people use them from morning to night.',
      '',
      'One advantage of smartphones is that they help us stay in contact with family and friends. We can send messages, make video calls and share photos in a few seconds, even when our relatives live in another country.',
      '',
      'One disadvantage is that smartphones can take too much of our time. Many people check their phones all the time, and they sleep less because they look at the screen late at night.',
    ].join('\n');
    const points = (...covered: boolean[]) =>
      covered.map((c, i) => ({ point: `Point ${i + 1}`, covered: c }));
    const plain = scoreEssay(baseInput({ text, topic }));

    it('an essay that does every part scores as before', () => {
      expect(plain.total).toBeGreaterThan(MISSING_POINT_TOTAL_CAP);
      expect(scoreEssay(baseInput({ text, topic, taskPoints: points(true, true, true) }))).toEqual(plain);
      expect(scoreEssay(baseInput({ text, topic, taskPoints: [] }))).toEqual(plain);
    });

    it('one part left out lowers relevance and keeps the total below Excellent', () => {
      const s = scoreEssay(baseInput({ text, topic, taskPoints: points(true, true, false) }));
      expect(s.relevance).toBe(67);
      expect(s.total).toBeLessThanOrEqual(MISSING_POINT_TOTAL_CAP);
      expect(s.qualityLabel).not.toBe('Excellent');
    });

    it('most of the task left out caps the total, but the level is not called A1 for it', () => {
      const s = scoreEssay(baseInput({ text, topic, taskPoints: points(true, false, false) }));
      expect(s.relevance).toBe(33);
      expect(s.total).toBeLessThanOrEqual(58);
      expect(s.cefrLevel).toBe('A2');
    });

    it('an off-topic essay stays off topic whatever the points say', () => {
      const parks = 'City parks are green and quiet. Children play there and old people walk.';
      const s = scoreEssay(baseInput({ text: parks, topic, taskPoints: points(true) }));
      expect(s.relevance).toBe(0);
    });
  });

  it('off-topic essay triggers the relevance floor', () => {
    const text = Array.from({ length: 100 }, () => 'unrelated').join(' ');
    const s = scoreEssay(baseInput({ text, topic: 'My favorite season' }));
    expect(s.relevance).toBeLessThan(25);
    expect(s.total).toBeLessThanOrEqual(42);
  });

  it('length below minimum caps the length sub-score', () => {
    const text = Array.from({ length: 40 }, () => 'word').join(' ');
    const s = scoreEssay(baseInput({ text }));
    expect(s.length).toBeLessThanOrEqual(72);
  });

  it('length way above maximum reduces length score', () => {
    const text = Array.from({ length: 400 }, () => 'word').join(' ');
    const s = scoreEssay(baseInput({ text }));
    expect(s.length).toBeLessThan(50);
  });

  it('grammar issues drop the grammar sub-score proportional to density', () => {
    const text = Array.from({ length: 100 }, () => 'word').join(' ');
    const many: GrammarIssue[] = Array.from({ length: 10 }, (_, i) => ({
      id: `g${i}`,
      message: 'issue',
      incorrectText: 'x',
      suggestedCorrection: 'y',
      offset: 0,
      length: 1,
      category: 'grammar',
    }));
    const clean = scoreEssay(baseInput({ text }));
    const withIssues = scoreEssay(baseInput({ text, grammarIssues: many }));
    expect(withIssues.grammar).toBeLessThan(clean.grammar);
    expect(withIssues.total).toBeLessThan(clean.total);
  });

  it('stricter difficulty gives a lower grammar sub-score for the same issues', () => {
    const text = Array.from({ length: 100 }, () => 'word').join(' ');
    const issue: GrammarIssue = {
      id: 'g', message: 'issue', incorrectText: 'x',
      suggestedCorrection: null, offset: 0, length: 1, category: 'grammar',
    };
    const b1 = scoreEssay(baseInput({ text, grammarIssues: [issue, issue, issue] }));
    const c1 = scoreEssay(baseInput({ text, grammarIssues: [issue, issue, issue], difficulty: 'C1' }));
    expect(c1.grammar).toBeLessThan(b1.grammar);
  });

  it('using hints reduces the independence sub-score', () => {
    const text = Array.from({ length: 100 }, () => 'word').join(' ');
    const none = scoreEssay(baseInput({ text }));
    const many = scoreEssay(baseInput({ text, usedHints: 5 }));
    expect(many.independence).toBeLessThan(none.independence);
  });

  it('vocabulary richness — unique words score higher than repeated', () => {
    const repeated = Array.from({ length: 60 }, () => 'apple').join(' ');
    // Real unique letter-only words (digits get stripped by normalizedWords).
    const uniqueBank = [
      'apple', 'banana', 'cherry', 'grape', 'lemon', 'mango', 'orange', 'peach',
      'plum', 'pear', 'melon', 'kiwi', 'lime', 'guava', 'papaya', 'coconut',
      'apricot', 'walnut', 'chestnut', 'raspberry', 'blueberry', 'blackberry',
      'strawberry', 'cranberry', 'fig', 'date', 'olive', 'tomato', 'potato', 'carrot',
      'cabbage', 'lettuce', 'spinach', 'onion', 'garlic', 'ginger', 'parsley', 'basil',
      'thyme', 'sage', 'mint', 'pepper', 'salt', 'sugar', 'honey', 'bread', 'butter',
      'cheese', 'yogurt', 'milk', 'juice', 'water', 'coffee', 'wine', 'beer', 'tea',
      'cocoa', 'candy', 'cookie', 'cake',
    ];
    const unique = uniqueBank.join(' ');
    const r = scoreEssay(baseInput({ text: repeated }));
    const u = scoreEssay(baseInput({ text: unique }));
    expect(u.vocabulary).toBeGreaterThan(r.vocabulary);
  });

  it('short essays (< 6 words) get complexity floor of 15', () => {
    const s = scoreEssay(baseInput({ text: 'One two three four' }));
    expect(s.complexity).toBe(15);
  });

  it('CEFR: high total + high complexity + high grammar → C1', () => {
    // Craft a substantial well-connected on-topic essay so all sub-scores clear the C1 gate.
    const text = [
      'My favorite season is undoubtedly spring, because the world seems to awaken after winter.',
      'During spring, the weather grows pleasantly warm, and rainy afternoons alternate with sunny days.',
      'For example, I usually go outside to the local park with my friends after lunch.',
      'On the other hand, summer feels too hot, and winter is often uncomfortably cold, therefore spring wins.',
      'However, autumn also has its charm, although the constant wind sometimes ruins outdoor activities.',
      'In my opinion, spring perfectly balances comfortable temperature, colorful flowers, and outdoor activity opportunities.',
      'Finally, spring inspires me because every year new adventures begin, and I feel motivated to try new hobbies outside.',
      'Also, I usually plan long walks and bicycle trips whenever the sunny weather returns.',
      'Because of these reasons, spring will always remain my favorite season, no matter how the world changes.',
      'Therefore, if someone asks me which season is best, I always answer confidently with the same word: spring.',
    ].join(' ');
    const s = scoreEssay(baseInput({ text, topic: 'My favorite season' }));
    expect(s.cefrLevel).toBe('C1');
    expect(s.qualityLabel).toBe('Excellent');
  });

  it('quality label maps by total thresholds', () => {
    const bad = scoreEssay(baseInput({ text: 'bad short' }));
    expect(bad.qualityLabel).toBe('Needs work');
  });

  it('total is always clamped to [0, 100]', () => {
    const s = scoreEssay(baseInput({ text: '', usedHints: 999 }));
    expect(s.total).toBeGreaterThanOrEqual(0);
    expect(s.total).toBeLessThanOrEqual(100);
    expect(s.independence).toBe(0);
  });
});
