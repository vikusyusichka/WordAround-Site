import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { VisibilityPicker } from './VisibilityPicker';
import { IconPicker } from './IconPicker';
import { CardEditor } from './CardEditor';
import { EditSetScreen } from './EditSetScreen';
import { emptyCard, type DraftCard } from '@/lib/createSetValidation';
import { SetEditConflictError } from '@/lib/setInfoPatch';
import { themeForColor } from '@/lib/setColors';
import type { FlashcardSet } from '@/lib/models';

/* The edit screen talks to Firestore through two hooks; stubbing them keeps
   this a test of the screen. */
const hooks = vi.hoisted(() => ({
  mutate: vi.fn(),
  reset: vi.fn(),
  isPending: false,
  isError: false,
  error: null as Error | null,
}));
vi.mock('@/hooks/useSets', () => ({
  useUpdateSet: () => ({
    mutate: hooks.mutate,
    reset: hooks.reset,
    isPending: hooks.isPending,
    isError: hooks.isError,
    error: hooks.error,
  }),
}));
vi.mock('@/hooks/useFolders', () => ({ useFoldersQuery: () => ({ data: [] }) }));
/* The leave guard needs a router; the test only needs to know when it's on. */
const guard = vi.hoisted(() => ({ dirty: [] as boolean[] }));
vi.mock('@/hooks/useLeaveGuard', () => ({
  useLeaveGuard: (isDirty: boolean) => {
    guard.dirty.push(isDirty);
    return { blocker: { status: 'idle' }, leave: async (go: () => unknown) => void (await go()) };
  },
}));
vi.mock('@/components/shell/LeaveGuardDialog', () => ({ LeaveGuardDialog: () => null }));
vi.mock('@/hooks/useSharedSets', () => ({
  useMySharedSets: () => ({ data: new Map(), isLoading: false }),
  visibilityOf: () => 'private',
}));

/* Stateful harness so the controlled inputs update on change (like the app). */
function CardEditorHarness({
  initial = [emptyCard()],
  showIncomplete,
}: {
  initial?: DraftCard[];
  showIncomplete?: boolean;
}) {
  const [cards, setCards] = useState<DraftCard[]>(initial);
  return (
    <CardEditor
      cards={cards}
      onChange={setCards}
      theme={themeForColor('red')}
      showIncomplete={showIncomplete}
    />
  );
}

describe('VisibilityPicker', () => {
  it('marks the active option, explains it, and fires onChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <VisibilityPicker
        value="private"
        onChange={onChange}
        theme={themeForColor('red')}
        label="Visibility"
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Visibility' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Private/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(/Only you can see it/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /By link/ }));
    expect(onChange).toHaveBeenCalledWith('link');
    await user.click(screen.getByRole('radio', { name: /Public/ }));
    expect(onChange).toHaveBeenCalledWith('public');
  });
});

describe('IconPicker', () => {
  it('fires onChange with the clicked icon', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <IconPicker
        value="rectangle.stack.fill"
        onChange={onChange}
        theme={themeForColor('red')}
        label="Icon"
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Choose icon' }));
    await user.click(screen.getByRole('button', { name: 'star.fill' }));
    expect(onChange).toHaveBeenCalledWith('star.fill');
  });
});

describe('CardEditor', () => {
  it('adds and removes cards', async () => {
    const user = userEvent.setup();
    render(<CardEditorHarness />);

    expect(screen.getAllByPlaceholderText('Word')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /Add card/ }));
    expect(screen.getAllByPlaceholderText('Word')).toHaveLength(2);

    const removeButtons = screen.getAllByRole('button', { name: /Remove card/ });
    expect(removeButtons).toHaveLength(2);
    await user.click(removeButtons[0]);
    expect(screen.getAllByPlaceholderText('Word')).toHaveLength(1);
  });

  it('edits a card field', async () => {
    const user = userEvent.setup();
    render(<CardEditorHarness />);
    const word = screen.getByPlaceholderText('Word');
    await user.type(word, 'hola');
    expect(word).toHaveValue('hola');
  });

  it('marks a card missing its translation until it is filled in', async () => {
    const user = userEvent.setup();
    render(
      <CardEditorHarness
        showIncomplete
        initial={[
          { ...emptyCard(), word: 'snow', translation: 'nieve' },
          { ...emptyCard(), word: 'rain' },
          emptyCard(),
        ]}
      />,
    );
    const translations = screen.getAllByPlaceholderText('Translation');
    expect(translations[0]).not.toHaveAttribute('aria-invalid');
    expect(translations[1]).toHaveAttribute('aria-invalid', 'true');
    /* A blank spare row is not an unfinished card. */
    expect(translations[2]).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText(/Add both a word and a translation/)).toBeInTheDocument();

    await user.type(translations[1], 'lluvia');
    expect(translations[1]).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(/Add both a word and a translation/)).not.toBeInTheDocument();
  });
});

const existingSet: FlashcardSet = {
  id: 'set1',
  ownerUID: 'u1',
  ownerEmail: 'e@x.co',
  title: 'Travel',
  description: 'Trips',
  privacy: 'Private',
  folderID: null,
  folderName: null,
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'airplane' },
  cards: [{ id: 'c1', word: 'a', translation: 'b', example: '' }],
  createdAt: 1000,
  updatedAt: 2000,
};

describe('EditSetScreen', () => {
  it('opens with the set filled in and saves the edited values', async () => {
    const user = userEvent.setup();
    hooks.mutate.mockClear();
    render(<EditSetScreen set={existingSet} onClose={vi.fn()} />);

    const title = screen.getByDisplayValue('Travel');
    expect(screen.getByDisplayValue('Trips')).toBeInTheDocument();

    await user.clear(title);
    await user.type(title, 'Travel v2');
    await user.click(screen.getByRole('button', { name: /Save changes/ }));

    expect(hooks.mutate).toHaveBeenCalledOnce();
    const [{ set, baseValues, values, force }] = hooks.mutate.mock.calls[0];
    expect(set.id).toBe('set1');
    expect(force).toBe(false);
    /* What the editor opened with, so only the title gets written. */
    expect(baseValues).toMatchObject({ title: 'Travel', description: 'Trips', visibility: 'private' });
    expect(values).toMatchObject({
      title: 'Travel v2',
      description: 'Trips',
      colorId: 'blue',
      visibility: 'private',
    });
  });

  it('refuses to save an empty title and closes on cancel', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    hooks.mutate.mockClear();
    render(<EditSetScreen set={existingSet} onClose={onClose} />);

    await user.clear(screen.getByDisplayValue('Travel'));
    await user.click(screen.getByRole('button', { name: /Save changes/ }));
    expect(hooks.mutate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Set title is required.');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  /* QA: Back from Edit set dropped a retyped name without asking. */
  it('asks before leaving once something is changed', async () => {
    const user = userEvent.setup();
    guard.dirty.length = 0;
    render(<EditSetScreen set={existingSet} onClose={vi.fn()} />);
    expect(guard.dirty.at(-1)).toBe(false);

    const title = screen.getByDisplayValue('Travel');
    await user.type(title, '!');
    expect(guard.dirty.at(-1)).toBe(true);

    await user.type(title, '{Backspace}');
    expect(guard.dirty.at(-1)).toBe(false);
  });

  it('asks before saving over a change made in another tab', async () => {
    const user = userEvent.setup();
    hooks.mutate.mockClear();
    hooks.reset.mockClear();
    hooks.isError = true;
    hooks.error = new SetEditConflictError(['title']);
    try {
      render(<EditSetScreen set={existingSet} onClose={vi.fn()} />);
      const dialog = screen.getByRole('alertdialog', { name: 'This set was changed somewhere else' });
      /* The general save error is not shown on top of it. */
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Save my version' }));
      expect(hooks.mutate).toHaveBeenCalledOnce();
      expect(hooks.mutate.mock.calls[0][0].force).toBe(true);

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(hooks.reset).toHaveBeenCalledOnce();
    } finally {
      hooks.isError = false;
      hooks.error = null;
    }
  });
});
