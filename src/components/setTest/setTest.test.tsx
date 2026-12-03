import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/speech', () => ({ speak: vi.fn() }));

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

const Harness = ({ set, onExit }: { set: FlashcardSet; onExit: () => void }) => {
  const test = useSetTest(set);
  return <SetTestScreen set={set} theme={themeForColor('blue')} test={test} onExit={onExit} />;
};

const renderTest = (settings: SetTestSettings, set = makeSet()) => {
  saveSetTestSettings(settings);
  const onExit = vi.fn();
  render(<Harness set={set} onExit={onExit} />);
  return { onExit };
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
    const { onExit } = renderTest({ count: 2, direction: 'translationToWord', types: ['written'] });
    await user.click(screen.getByRole('button', { name: 'Start test' }));

    await user.click(screen.getByRole('button', { name: 'Back to set' }));
    expect(onExit).toHaveBeenCalledTimes(1);

    await user.type(within(questions()[0]).getByRole('textbox'), 'x');
    await user.click(screen.getByRole('button', { name: 'Back to set' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave the test?' })).toBeInTheDocument();
    expect(onExit).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onExit).toHaveBeenCalledTimes(2);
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
