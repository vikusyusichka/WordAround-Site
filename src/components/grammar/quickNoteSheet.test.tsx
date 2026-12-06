/* The quick-note sheet with no topic to file the note in (QA round 4): it
   used to show an empty picker and a save button that stayed off, with no
   word why. Now the note can name its own topic. */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { QuickNoteSheet } from './QuickNoteSheet';
import { makeGrammarTopic } from '@/lib/grammarFactories';
import { useGrammarSettings } from '@/stores/grammarSettingsStore';
import type { GrammarNoteTopic } from '@/lib/models';

const made = makeGrammarTopic({ id: 'new1', ownerUID: 'u', title: 'Past tense', now: 0 });
const mistakes = { ...makeGrammarTopic({ id: 'm', ownerUID: 'u', title: 'Mistakes', now: 0 }), isMistakesTopic: true };

const renderSheet = (topics: GrammarNoteTopic[], onCreateTopic = vi.fn().mockResolvedValue(made)) => {
  const onSave = vi.fn();
  render(
    <QuickNoteSheet
      open
      topics={topics}
      isSaving={false}
      onSave={onSave}
      onCreateTopic={onCreateTopic}
      onClose={vi.fn()}
    />,
  );
  return { onSave, onCreateTopic };
};

beforeEach(() => {
  useGrammarSettings.getState().resetAll();
});

describe('QuickNoteSheet without topics', () => {
  it('asks for a topic name, makes the topic and files the note in it', async () => {
    const user = userEvent.setup();
    /* Common Mistakes exists but is not offered, as before. */
    const { onSave, onCreateTopic } = renderSheet([mistakes]);
    expect(screen.getByText(/You have no topics yet/)).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Example: Ser vs Estar'), 'Was / were');
    const save = screen.getByRole('button', { name: 'Save quick note' });
    expect(save).toBeEnabled();

    /* No name yet: it says so instead of doing nothing. */
    await user.click(save);
    expect(screen.getByRole('alert')).toHaveTextContent('Give the new topic a name.');
    expect(onCreateTopic).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText('e.g. Spanish verbs'), 'Past tense');
    await user.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.anything(), made, true));
    expect(onCreateTopic).toHaveBeenCalledWith('Past tense');
  });

  it('does not make the topic twice when the note save is tried again', async () => {
    const user = userEvent.setup();
    const { onSave, onCreateTopic } = renderSheet([]);
    await user.type(screen.getByPlaceholderText('Example: Ser vs Estar'), 'Was / were');
    await user.type(screen.getByPlaceholderText('e.g. Spanish verbs'), 'Past tense');
    await user.click(screen.getByRole('button', { name: 'Save quick note' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Save quick note' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onCreateTopic).toHaveBeenCalledTimes(1);
  });

  it('says so when the topic cannot be made', async () => {
    const user = userEvent.setup();
    renderSheet([], vi.fn().mockRejectedValue(new Error('offline')));
    await user.type(screen.getByPlaceholderText('Example: Ser vs Estar'), 'Was / were');
    await user.type(screen.getByPlaceholderText('e.g. Spanish verbs'), 'Past tense');
    await user.click(screen.getByRole('button', { name: 'Save quick note' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('QuickNoteSheet with topics', () => {
  it('files into the picked topic, and offers a new one at the end of the list', async () => {
    const user = userEvent.setup();
    const verbs = makeGrammarTopic({ id: 't1', ownerUID: 'u', title: 'Verbs', now: 0 });
    const { onSave, onCreateTopic } = renderSheet([verbs]);
    expect(screen.queryByPlaceholderText('e.g. Spanish verbs')).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'New topic…' })).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Example: Ser vs Estar'), 'Ser');
    await user.click(screen.getByRole('button', { name: 'Save quick note' }));
    expect(onSave).toHaveBeenCalledWith(expect.anything(), verbs, true);
    expect(onCreateTopic).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByRole('combobox'), 'New topic…');
    expect(screen.getByPlaceholderText('e.g. Spanish verbs')).toBeInTheDocument();
  });
});
