import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { StudyCard } from './StudyCard';
import { StudyControls } from './StudyControls';
import { RoundFinish } from './RoundFinish';
import { FilterTabs } from './FilterTabs';
import { CardListRow } from './CardListRow';
import * as speech from '@/lib/speech';
import { themeForColor } from '@/lib/setColors';
import type { Flashcard } from '@/lib/models';

const card: Flashcard = { id: 'c1', word: 'hello', translation: 'привіт', example: 'hi there' };
const theme = themeForColor('blue');

describe('StudyCard', () => {
  it('renders the word and flips on click', async () => {
    const user = userEvent.setup();
    const onFlip = vi.fn();
    render(
      <StudyCard
        card={card}
        showTranslation={false}
        theme={theme}
        isMastered={false}
        onFlip={onFlip}
        onToggleMastered={() => {}}
        onSpeak={() => {}}
      />,
    );
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(screen.getByText('привіт')).toBeInTheDocument(); // back face present in DOM
    await user.click(screen.getByRole('button', { name: /flip/i }));
    expect(onFlip).toHaveBeenCalled();
  });

  it('speaks the word via the speaker button', async () => {
    const user = userEvent.setup();
    const onSpeak = vi.fn();
    render(
      <StudyCard
        card={card}
        showTranslation={false}
        theme={theme}
        isMastered={false}
        onFlip={() => {}}
        onToggleMastered={() => {}}
        onSpeak={onSpeak}
      />,
    );
    await user.click(screen.getAllByRole('button', { name: /speak/i })[0]);
    expect(onSpeak).toHaveBeenCalledWith('hello', 'en-US');
  });

  it('offers the full-screen view, the only place the image is shown', async () => {
    const user = userEvent.setup();
    const onExpand = vi.fn();
    render(
      <StudyCard
        card={card}
        showTranslation={false}
        theme={theme}
        isMastered={false}
        onFlip={() => {}}
        onToggleMastered={() => {}}
        onSpeak={() => {}}
        onExpand={onExpand}
      />,
    );
    await user.click(screen.getAllByRole('button', { name: /full screen/i })[0]);
    expect(onExpand).toHaveBeenCalledOnce();
  });
});

describe('StudyControls — progress tracked', () => {
  const renderAnswer = () => {
    const handlers = {
      onKnow: vi.fn(),
      onDontKnow: vi.fn(),
      onUndo: vi.fn(),
      onFlip: vi.fn(),
      onPrev: vi.fn(),
      onNext: vi.fn(),
    };
    render(<StudyControls mode="answer" {...handlers} />);
    return handlers;
  };

  it("swaps the arrows for Don't know and Know", async () => {
    const user = userEvent.setup();
    const h = renderAnswer();
    expect(screen.queryByRole('button', { name: /next card/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /don't know/i }));
    await user.click(screen.getByRole('button', { name: /^know/i }));
    expect(h.onDontKnow).toHaveBeenCalledOnce();
    expect(h.onKnow).toHaveBeenCalledOnce();
  });

  it('answers with ← and →, flips with Space and undoes with Ctrl/Cmd+Z', () => {
    const h = renderAnswer();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'Z', metaKey: true });
    expect(h.onDontKnow).toHaveBeenCalledOnce();
    expect(h.onKnow).toHaveBeenCalledOnce();
    expect(h.onFlip).toHaveBeenCalledOnce();
    expect(h.onUndo).toHaveBeenCalledTimes(2);
    expect(h.onNext).not.toHaveBeenCalled();
    expect(h.onPrev).not.toHaveBeenCalled();
  });

  it('leaves the keys alone while typing in a field', () => {
    const h = renderAnswer();
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(h.onKnow).not.toHaveBeenCalled();
    input.remove();
  });
});

describe('StudyControls', () => {
  it('pages with plain arrows — no known / unknown text', async () => {
    const user = userEvent.setup();
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onFlip = vi.fn();
    render(<StudyControls onPrev={onPrev} onNext={onNext} onFlip={onFlip} />);
    expect(screen.queryByText(/I knew it/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Still learning/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /next card/i }));
    await user.click(screen.getByRole('button', { name: /previous card/i }));
    await user.click(screen.getByRole('button', { name: /flip/i }));
    expect(onNext).toHaveBeenCalledOnce();
    expect(onPrev).toHaveBeenCalledOnce();
    expect(onFlip).toHaveBeenCalledOnce();
  });

  it('pages with the arrow keys and greys out an arrow at either end', () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    render(
      <StudyControls onPrev={onPrev} onNext={onNext} onFlip={() => {}} canPrev={false} />,
    );
    expect(screen.getByRole('button', { name: /previous card/i })).toBeDisabled();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onPrev).not.toHaveBeenCalled();
    expect(onNext).toHaveBeenCalledOnce();
  });
});

describe('RoundFinish', () => {
  it('shows the iOS layout: title, three counts and two actions', async () => {
    const user = userEvent.setup();
    const onStudyLearning = vi.fn();
    const onRestart = vi.fn();
    render(
      <RoundFinish
        known={2}
        learning={18}
        total={22}
        canStudyLearning
        theme={theme}
        onStudyLearning={onStudyLearning}
        onRestart={onRestart}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Round completed!' })).toBeInTheDocument();
    for (const [count, label] of [
      ['2', 'Known'],
      ['22', 'Total'],
      ['18', 'Learning'],
    ]) {
      expect(screen.getByText(count)).toBeInTheDocument();
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('Go through only the cards in Studied')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Study learning cards again/ }));
    await user.click(screen.getByRole('button', { name: /^Restart/ }));
    expect(onStudyLearning).toHaveBeenCalledOnce();
    expect(onRestart).toHaveBeenCalledOnce();
  });

  it('greys out "study again" when no card is left in Studied, and says so', () => {
    render(
      <RoundFinish
        known={5}
        learning={0}
        total={5}
        canStudyLearning={false}
        theme={theme}
        onStudyLearning={() => {}}
        onRestart={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: /Study learning cards again/ })).toBeDisabled();
    expect(screen.getByText('No cards left in Studied')).toBeInTheDocument();
  });
});

describe('FilterTabs', () => {
  it('marks the active tab and fires onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <FilterTabs
        value="all"
        counts={{ all: 3, studied: 1, remaining: 2, mastered: 0 }}
        theme={theme}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('tab', { name: /All/ })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: /Studied/ }));
    expect(onChange).toHaveBeenCalledWith('studied');
  });
});

describe('CardListRow', () => {
  const renderRow = (overrides: Partial<Flashcard> = {}, props: Record<string, unknown> = {}) =>
    render(
      <CardListRow
        card={{ ...card, ...overrides }}
        index={0}
        theme={theme}
        isMastered={false}
        onToggleMastered={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        {...props}
      />,
    );

  it('fires edit and delete', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    renderRow({}, { onEdit, onDelete });
    await user.click(screen.getByRole('button', { name: /edit card/i }));
    await user.click(screen.getByRole('button', { name: /delete card/i }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('shows the example sentence, which has no other home on this screen', () => {
    renderRow();
    expect(screen.getByText('Example: hi there')).toBeInTheDocument();
  });

  it('leaves the example row out entirely when there is no example', () => {
    renderRow({ example: '   ' });
    expect(screen.queryByText(/^Example:/)).not.toBeInTheDocument();
  });

  it('toggles the mastered heart', async () => {
    const user = userEvent.setup();
    const onToggleMastered = vi.fn();
    renderRow({}, { onToggleMastered });
    const heart = screen.getByRole('button', { name: /mastered/i });
    expect(heart).toHaveAttribute('aria-pressed', 'false');
    await user.click(heart);
    expect(onToggleMastered).toHaveBeenCalledOnce();
  });

  it('speaks the word and then the translation', async () => {
    const user = userEvent.setup();
    const spoken: { text: string; lang: string }[] = [];
    vi.spyOn(speech, 'speakSequence').mockImplementation((parts) => {
      spoken.push(...parts);
    });
    renderRow();
    await user.click(screen.getByRole('button', { name: /speak/i }));
    expect(spoken).toEqual([
      { text: 'hello', lang: 'en-US' },
      { text: 'привіт', lang: 'uk-UA' },
    ]);
  });
});
