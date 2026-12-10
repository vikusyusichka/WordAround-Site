/* QA: after a refused Save, filling in the title (and the rest) left the
   editor still asking for them until Save was pressed again. The list now
   follows the test as it is. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';

vi.mock('@/hooks/useUid', () => ({ useUid: () => 'me' }));

import type { CustomTest } from '@/lib/customTests/model';

import { TestEditor } from './TestEditor';

const blank: CustomTest = {
  id: 't1',
  ownerId: 'me',
  ownerName: 'Me',
  title: '',
  description: '',
  languageId: 'english',
  timeLimitMinutes: null,
  sections: [],
  createdAt: 1,
  updatedAt: 1,
};

const editor = (onSave = vi.fn()) => {
  render(<TestEditor initial={blank} isSaving={false} saveFailed={false} onSave={onSave} onCancel={vi.fn()} />);
  return onSave;
};

describe('TestEditor', () => {
  it('lists nothing before Save, then drops each problem as it is fixed', async () => {
    const user = userEvent.setup();
    const onSave = editor();
    expect(screen.queryByText('Give the test a title.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^save/i }));
    expect(screen.getByText('Give the test a title.')).toBeInTheDocument();
    expect(screen.getByText('Add at least one section.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText('e.g. DELE B2 practice — reading'), 'Mock test');
    expect(screen.queryByText('Give the test a title.')).not.toBeInTheDocument();
    expect(screen.getByText('Add at least one section.')).toBeInTheDocument();
  });

  it('only spaces in the title still count as no title', async () => {
    const user = userEvent.setup();
    editor();
    await user.click(screen.getByRole('button', { name: /^save/i }));
    await user.type(screen.getByPlaceholderText('e.g. DELE B2 practice — reading'), '   ');
    expect(screen.getByText('Give the test a title.')).toBeInTheDocument();
  });
});
