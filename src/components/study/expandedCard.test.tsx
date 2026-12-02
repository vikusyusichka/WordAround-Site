import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { ExpandedCard } from './ExpandedCard';
import type { CardStudy } from '@/hooks/useStudySession';
import { cardsForFilter, progressCounts } from '@/lib/cardProgress';
import {
  activeCard,
  canGoBack,
  initialStudyState,
  roundStats,
  type StudyState,
} from '@/lib/studySession';
import { themeForColor } from '@/lib/setColors';
import type { Flashcard } from '@/lib/models';

const cards: Flashcard[] = [
  {
    id: 'c1',
    word: 'hello',
    translation: 'привіт',
    example: 'hi there',
    imageURL: 'https://example.com/hello.jpg',
  },
  { id: 'c2', word: 'bye', translation: 'бувай', example: '' },
];

const theme = themeForColor('blue');

/** A study controller over a fixed state, with every action a spy. */
const fakeStudy = (overrides: Partial<StudyState> = {}, learningCount = 0): CardStudy => {
  const state = { ...initialStudyState(cards), ...overrides };
  return {
    state,
    statuses: {},
    card: activeCard(state),
    stats: roundStats(state),
    counts: progressCounts(state.cards, {}),
    listedCards: cardsForFilter(state.cards, {}, state.selectedFilter),
    canGoBack: canGoBack(state),
    learningCount,
    flip: vi.fn(),
    answer: vi.fn(),
    back: vi.fn(),
    goNext: vi.fn(),
    goPrev: vi.fn(),
    shuffle: vi.fn(),
    setTrackProgress: vi.fn(),
    selectFilter: vi.fn(),
    toggleMastered: vi.fn(),
    studyLearning: vi.fn(),
    restart: vi.fn(),
    addCard: vi.fn(),
    saveEdit: vi.fn(),
    deleteCard: vi.fn(),
  };
};

const renderExpanded = (study = fakeStudy(), onClose = vi.fn(), onRequestRestart = vi.fn()) => {
  render(
    <ExpandedCard
      open
      study={study}
      theme={theme}
      onClose={onClose}
      onRequestRestart={onRequestRestart}
    />,
  );
  return { study, onClose, onRequestRestart };
};

describe('ExpandedCard', () => {
  /* Regression. The overlay used to be wrapped in AnimatePresence, which waits
     for every motion child inside it to report its exit before removing the
     wrapper. The card unmounts while the overlay is open — a new one replaces
     it on every answer, and the round-end summary replaces the slot entirely —
     which left the wrapper waiting on a child that no longer existed. The exit
     never finished, so closing left an invisible full-screen dialog in the DOM
     that swallowed every click on the page behind it. */
  it('leaves nothing behind when it closes, even after the card has changed', () => {
    const props = { theme, onClose: vi.fn(), onRequestRestart: vi.fn() };
    const { rerender } = render(<ExpandedCard open study={fakeStudy()} {...props} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const answered = fakeStudy({ currentCardIndex: 1, roundAnswers: { c1: 'known' } });
    rerender(<ExpandedCard open study={answered} {...props} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    rerender(<ExpandedCard open={false} study={answered} {...props} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes cleanly from the round-end summary too', () => {
    const props = { theme, onClose: vi.fn(), onRequestRestart: vi.fn() };
    const finished = fakeStudy({ isShowingRoundFinish: true });
    const { rerender } = render(<ExpandedCard open study={finished} {...props} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    rerender(<ExpandedCard open={false} study={finished} {...props} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the image and the example — the two things no other screen shows', () => {
    renderExpanded();
    expect(screen.getAllByText('Example: hi there').length).toBeGreaterThan(0);
    const images = screen.getAllByRole('presentation', { hidden: true });
    expect(images.some((img) => img.getAttribute('src') === cards[0].imageURL)).toBe(true);
  });

  it('renders both faces with their sublabels', () => {
    renderExpanded();
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(screen.getByText('привіт')).toBeInTheDocument();
    expect(screen.getByText('Word')).toBeInTheDocument();
    expect(screen.getByText('Translation')).toBeInTheDocument();
  });

  it('answers with the arrow keys and flips with space', () => {
    const { study } = renderExpanded();
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    fireEvent.keyDown(document, { key: ' ' });
    expect(study.answer).toHaveBeenNthCalledWith(1, 'known');
    expect(study.answer).toHaveBeenNthCalledWith(2, 'unknown');
    expect(study.flip).toHaveBeenCalledOnce();
  });

  it('closes on Escape and on the close button', async () => {
    const user = userEvent.setup();
    const { onClose } = renderExpanded();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('has an undo button that is off while there is nothing to undo', () => {
    renderExpanded();
    expect(screen.getByRole('button', { name: /previous card/i })).toBeDisabled();
  });

  it('undoes with the button, Backspace and Ctrl/Cmd+Z', async () => {
    const user = userEvent.setup();
    const study = fakeStudy({
      currentCardIndex: 1,
      roundAnswers: { c1: 'known' },
      history: [{ cardId: 'c1', previousAnswer: null, previousStatus: null }],
    });
    renderExpanded(study);
    await user.click(screen.getByRole('button', { name: /previous card/i }));
    fireEvent.keyDown(document, { key: 'Backspace' });
    fireEvent.keyDown(document, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'z', metaKey: true });
    expect(study.back).toHaveBeenCalledTimes(4);
  });

  it('ignores its keys while a dialog on top owns the keyboard', () => {
    const study = fakeStudy();
    render(
      <ExpandedCard open isSuspended study={study} theme={theme} onClose={vi.fn()} onRequestRestart={vi.fn()} />,
    );
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(study.answer).not.toHaveBeenCalled();
  });

  it('shows no round summary while progress is not tracked', () => {
    renderExpanded(fakeStudy({ isShowingRoundFinish: true, trackProgress: false }));
    expect(screen.queryByRole('button', { name: /^restart/i })).not.toBeInTheDocument();
    expect(screen.getByText('Word')).toBeInTheDocument();
  });

  it('shows the round summary once the round is over, and asks before restarting', async () => {
    const user = userEvent.setup();
    const study = fakeStudy({ isShowingRoundFinish: true }, 1);
    const { onRequestRestart } = renderExpanded(study);
    expect(screen.queryByText('Word')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /study learning cards again/i }));
    expect(study.studyLearning).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: /^restart/i }));
    expect(onRequestRestart).toHaveBeenCalledOnce();
    expect(study.restart).not.toHaveBeenCalled();
  });

  it('does not answer from the summary', () => {
    const study = fakeStudy({ isShowingRoundFinish: true });
    renderExpanded(study);
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(study.answer).not.toHaveBeenCalled();
  });
});
