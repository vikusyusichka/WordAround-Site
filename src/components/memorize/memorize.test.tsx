import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({
  fetchCardProgress: vi.fn().mockResolvedValue({}),
  queueProgressSave: vi.fn(),
}));
vi.mock('@/lib/cardProgressService', () => service);
vi.mock('@/hooks/useUid', () => ({ useUid: () => 'u1' }));
vi.mock('@/lib/speech', () => ({ speak: vi.fn() }));

import '@/lib/i18n';
import { MemorizeScreen } from './MemorizeScreen';
import { useMemorize } from '@/hooks/useMemorize';
import { cardProgressKey } from '@/hooks/useCardProgress';
import { DEFAULT_MEMORIZE_SETTINGS, startSession } from '@/lib/memorizeSession';
import { saveMemorizeSession, saveMemorizeSettings } from '@/lib/memorizeStorage';
import { themeForColor } from '@/lib/setColors';
import type { CardStatuses } from '@/lib/cardProgress';
import type { FlashcardSet } from '@/lib/models';

const set: FlashcardSet = {
  id: 's1',
  ownerUID: 'u1',
  ownerEmail: '',
  title: 'Animals',
  description: '',
  privacy: 'Private',
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'star' },
  cards: [
    { id: 'a', word: 'cat', translation: 'кіт', example: '' },
    { id: 'b', word: 'dog', translation: 'пес', example: '' },
    { id: 'c', word: 'cow', translation: 'корова', example: '' },
    { id: 'd', word: 'fox', translation: 'лис', example: '' },
  ],
  createdAt: 0,
  updatedAt: 0,
};

const Harness = ({ onExit }: { onExit: () => void }) => {
  const memorize = useMemorize(set);
  return <MemorizeScreen set={set} theme={themeForColor('blue')} memorize={memorize} onExit={onExit} />;
};

const renderMemorize = (saved: CardStatuses = {}) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(cardProgressKey('u1', 's1'), saved);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const onExit = vi.fn();
  render(<Harness onExit={onExit} />, { wrapper });
  return { qc, onExit };
};

const optionButtons = () =>
  screen.getAllByRole('button').filter((b) => /^[1-4]/.test(b.textContent ?? ''));

describe('Memorize', () => {
  beforeEach(() => {
    localStorage.clear();
    service.queueProgressSave.mockClear();
    saveMemorizeSettings(DEFAULT_MEMORIZE_SETTINGS);
  });

  it('starts with multiple choice on the first card and answers with a number key', async () => {
    renderMemorize();
    expect(await screen.findByText('Choose the translation')).toBeInTheDocument();
    expect(screen.getByText('cat')).toBeInTheDocument();
    const options = optionButtons();
    expect(options).toHaveLength(4);
    const right = options.findIndex((b) => b.textContent?.includes('кіт'));
    fireEvent.keyDown(document.body, { key: String(right + 1) });
    expect(await screen.findByText('Correct!')).toBeInTheDocument();
    /* Enter moves on without waiting for the pause. */
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(await screen.findByText('dog')).toBeInTheDocument();
  });

  it('a wrong pick shows the right answer, Continue and "I was right"; Continue marks it Studied', async () => {
    const user = userEvent.setup();
    renderMemorize();
    await screen.findByText('cat');
    const wrong = optionButtons().find((b) => !b.textContent?.includes('кіт')) as HTMLElement;
    await user.click(wrong);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('кіт')).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'I was right' })).toBeInTheDocument();
    await user.click(within(alert).getByRole('button', { name: 'Continue' }));
    expect(service.queueProgressSave).toHaveBeenLastCalledWith('u1', 's1', { a: 'learning' }, { scope: 'own' });
    expect(screen.getByText('dog')).toBeInTheDocument();
  });

  it('the written step accepts a variant answer with Enter', async () => {
    saveMemorizeSettings({ ...DEFAULT_MEMORIZE_SETTINGS, choice: false });
    renderMemorize();
    const input = await screen.findByRole('textbox', { name: 'Type your answer' });
    expect(screen.getByText('Type the translation')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '  КІТ ' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(await screen.findByText('Correct!')).toBeInTheDocument();
    /* Written was the only step and there was no slip: Mastered. */
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(service.queueProgressSave).toHaveBeenLastCalledWith('u1', 's1', { a: 'mastered' }, { scope: 'own' });
  });

  it('puts Studied cards first and leaves Mastered ones out', async () => {
    renderMemorize({ a: 'mastered', c: 'learning' });
    expect(await screen.findByText('cow')).toBeInTheDocument();
    expect(screen.getByText('0 / 3 learned')).toBeInTheDocument();
  });

  it('says so when every card is mastered, and can include them', async () => {
    const user = userEvent.setup();
    renderMemorize({ a: 'mastered', b: 'mastered', c: 'mastered', d: 'mastered' });
    expect(await screen.findByText('Every card here is mastered')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Include mastered cards' }));
    expect(await screen.findByText('cat')).toBeInTheDocument();
  });

  it('offers to continue a saved session, or start over', async () => {
    const user = userEvent.setup();
    const saved = startSession(['d', 'b'], DEFAULT_MEMORIZE_SETTINGS, set.cards);
    saveMemorizeSession('u1', 's1', saved);
    renderMemorize();
    expect(await screen.findByText('Continue where you left off?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('fox')).toBeInTheDocument();
  });

  it('saves every step, so a reload continues', async () => {
    renderMemorize();
    await screen.findByText('cat');
    await waitFor(() =>
      expect(localStorage.getItem('wordaround.memorize.session.u1.s1')).not.toBeNull(),
    );
  });

  it('the settings sheet warns before a change that restarts the session', async () => {
    const user = userEvent.setup();
    renderMemorize();
    await screen.findByText('cat');
    const right = optionButtons().findIndex((b) => b.textContent?.includes('кіт'));
    fireEvent.keyDown(document.body, { key: String(right + 1) });
    fireEvent.keyDown(document.body, { key: 'Enter' });
    await user.click(screen.getByRole('button', { name: 'Memorize settings' }));
    const dialog = screen.getByRole('dialog', { name: 'Memorize settings' });
    await user.click(within(dialog).getByRole('button', { name: 'Word' }));
    expect(within(dialog).getByText('These changes start the session over.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save and start over' }));
    expect(await screen.findByText('Choose the word')).toBeInTheDocument();
    expect(screen.getByText('кіт')).toBeInTheDocument();
  });

  it('closes back to the set', async () => {
    const user = userEvent.setup();
    const { onExit } = renderMemorize();
    await screen.findByText('cat');
    await user.click(screen.getByRole('button', { name: 'Back to set' }));
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('keeps both steps from being switched off together', async () => {
    const user = userEvent.setup();
    renderMemorize();
    await screen.findByText('cat');
    await user.click(screen.getByRole('button', { name: 'Memorize settings' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('switch', { name: 'Multiple choice' }));
    expect(within(dialog).getByRole('switch', { name: 'Written' })).toBeDisabled();
  });
});
