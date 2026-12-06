import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/speech', () => ({ speak: vi.fn() }));

/* Navigation stands in for the router: `leave()` is any way out (✕, the
   sidebar, Back), held while the screen's blocker says so; `left` counts the
   times it went through. */
const nav = vi.hoisted(() => ({ leave: () => {}, left: 0 }));
vi.mock('@tanstack/react-router', async () => {
  const { useState } = await import('react');
  return {
    useBlocker: ({ shouldBlockFn }: { shouldBlockFn: () => boolean }) => {
      const [blocked, setBlocked] = useState(false);
      nav.leave = () => {
        if (shouldBlockFn()) setBlocked(true);
        else nav.left += 1;
      };
      return blocked
        ? {
            status: 'blocked',
            proceed: () => {
              setBlocked(false);
              nav.left += 1;
            },
            reset: () => setBlocked(false),
          }
        : { status: 'idle' };
    },
  };
});

import '@/lib/i18n';
import { SetTestScreen } from './SetTestScreen';
import { useSetTest } from '@/hooks/useSetTest';
import type { SetTestSettings } from '@/lib/setTestSession';
import { saveSetTestSettings } from '@/lib/setTestStorage';
import { themeForColor } from '@/lib/setColors';
import type { Flashcard, FlashcardSet } from '@/lib/models';

const cards: Flashcard[] = [
  { id: 'a', word: 'cat', translation: 'кіт', example: '' },
  { id: 'b', word: 'dog', translation: 'пес', example: '' },
  { id: 'c', word: 'cow', translation: 'корова', example: '' },
  { id: 'd', word: 'fox', translation: 'лис', example: '' },
];
const translationOf = new Map(cards.map((c) => [c.word, c.translation]));

const makeSet = (over: Partial<FlashcardSet> = {}): FlashcardSet => ({
  id: 's1',
  ownerUID: 'u1',
  ownerEmail: '',
  title: 'Animals',
  description: '',
  privacy: 'Private',
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'star' },
  cards,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

const Harness = ({ set }: { set: FlashcardSet }) => {
  const test = useSetTest(set);
  return <SetTestScreen set={set} theme={themeForColor('blue')} test={test} onExit={() => nav.leave()} />;
};

const renderTest = (settings: SetTestSettings, set = makeSet()) => {
  saveSetTestSettings(settings);
  nav.left = 0;
  render(<Harness set={set} />);
};

const questions = () => screen.getAllByRole('group', { name: /^Question \d+ of \d+$/ });

/** The prompt of a choice or written question: the first big line. */
const promptIn = (q: HTMLElement) =>
  [...q.querySelectorAll('span')].map((s) => s.textContent ?? '').find((text) => translationOf.has(text)) ?? '';

describe('Test from a set', () => {
  beforeAll(() => {
    /* jsdom has no layout, so no scrolling. */
    Element.prototype.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  it('fits the settings to the set, then marks a perfect written test', async () => {
    const user = userEvent.setup();
    renderTest({ count: 20, direction: 'wordToTranslation', types: ['written'] });

    expect(screen.getByText('up to 4')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Questions' })).toHaveValue(4);
    await user.click(screen.getByRole('button', { name: 'Fewer questions' }));
    await user.click(screen.getByRole('button', { name: 'Start test' }));

    const qs = questions();
    expect(qs).toHaveLength(3);
    for (const q of qs) {
      await user.type(within(q).getByRole('textbox'), translationOf.get(promptIn(q)) ?? '');
    }
    expect(screen.getByText('3 / 3 answered')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit test' }));
    expect(screen.getByText('Excellent!')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('3 of 3 correct')).toBeInTheDocument();
  });

  it('answers true / false by the pair shown', async () => {
    const user = userEvent.setup();
    renderTest({ count: 4, direction: 'wordToTranslation', types: ['trueFalse'] });
    await user.click(screen.getByRole('button', { name: 'Start test' }));

    for (const q of questions()) {
      const texts = [...q.querySelectorAll('span')].map((s) => s.textContent ?? '');
      const word = texts.find((text) => translationOf.has(text)) ?? '';
      const paired = texts[texts.indexOf(word) + 2] ?? '';
      const isPair = translationOf.get(word) === paired;
      await user.click(within(q).getByRole('button', { name: isPair ? 'True' : 'False' }));
    }
    await user.click(screen.getByRole('button', { name: 'Submit test' }));
    expect(screen.getByText('4 of 4 correct')).toBeInTheDocument();
  });

  it('asks before handing in blanks, and marks them wrong', async () => {
    const user = userEvent.setup();
    renderTest({ count: 4, direction: 'wordToTranslation', types: ['choice'] });
    await user.click(screen.getByRole('button', { name: 'Start test' }));

    const [first] = questions();
    const right = translationOf.get(promptIn(first)) ?? '';
    await user.click(within(first).getByRole('button', { name: new RegExp(right) }));
    expect(within(first).getByRole('button', { name: new RegExp(right) })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Submit test' }));
    expect(screen.getByRole('alert')).toHaveTextContent('3 questions have no answer yet.');
    await user.click(screen.getByRole('button', { name: 'Submit anyway' }));

    expect(screen.getByText('1 of 4 correct')).toBeInTheDocument();
    expect(screen.getAllByText(/no answer$/)).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Mistakes · 3' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Retake test' }));
    expect(questions()).toHaveLength(4);
    expect(screen.getByText('0 / 4 answered')).toBeInTheDocument();
  });

  it('asks before leaving with answers given, not before', async () => {
    const user = userEvent.setup();
    renderTest({ count: 2, direction: 'translationToWord', types: ['written'] });
    await user.click(screen.getByRole('button', { name: 'Start test' }));

    await user.click(screen.getByRole('button', { name: 'Back to set' }));
    expect(nav.left).toBe(1);

    await user.type(within(questions()[0]).getByRole('textbox'), 'x');
    await user.click(screen.getByRole('button', { name: 'Back to set' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave the test?' })).toBeInTheDocument();
    expect(nav.left).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(within(questions()[0]).getByRole('textbox')).toHaveValue('x');

    await user.click(screen.getByRole('button', { name: 'Back to set' }));
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(nav.left).toBe(2);
  });

  /* QA: the sidebar did nothing during the test, nor after the mark. */
  it('the sidebar (any way out) asks during the test and just goes after it', async () => {
    const user = userEvent.setup();
    renderTest({ count: 2, direction: 'translationToWord', types: ['written'] });
    await user.click(screen.getByRole('button', { name: 'Start test' }));
    await user.type(within(questions()[0]).getByRole('textbox'), 'x');

    act(() => nav.leave());
    expect(screen.getByRole('alertdialog', { name: 'Leave the test?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Submit test' }));
    await user.click(screen.getByRole('button', { name: 'Submit anyway' }));
    act(() => nav.leave());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(nav.left).toBe(1);
  });

  it('Enter in a written answer moves to the next question', async () => {
    renderTest({ count: 2, direction: 'wordToTranslation', types: ['written'] });
    fireEvent.click(screen.getByRole('button', { name: 'Start test' }));
    const [first, second] = questions().map((q) => within(q).getByRole('textbox'));
    first.focus();
    fireEvent.keyDown(first, { key: 'Enter' });
    expect(second).toHaveFocus();
    expect(screen.queryByText(/correct$/)).not.toBeInTheDocument();
  });

  it('a set with one answer can only be written', () => {
    renderTest(
      { count: 5, direction: 'wordToTranslation', types: ['choice', 'trueFalse'] },
      makeSet({
        cards: [
          { id: 'a', word: 'cat', translation: 'кіт', example: '' },
          { id: 'b', word: 'kitty', translation: 'кіт', example: '' },
        ],
      }),
    );
    expect(screen.getByRole('switch', { name: 'Multiple choice' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'True or false' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Written' })).toBeChecked();
    expect(screen.getAllByText('Needs at least two different answers in the set')).toHaveLength(2);
  });

  it('a set without full cards has nothing to test', () => {
    renderTest(
      { count: 5, direction: 'wordToTranslation', types: ['written'] },
      makeSet({ cards: [{ id: 'a', word: 'cat', translation: ' ', example: '' }] }),
    );
    expect(screen.getByText('Nothing to test yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start test' })).not.toBeInTheDocument();
  });
});
