/* QA: DELE reading 37/36 left "Save result" greyed out with nothing saying
   which number to fix. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useExams', () => ({
  useSaveAttempt: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
}));

import { ScoreEntryCard } from './ScoreEntryCard';
import { DELE } from '@/lib/exams/specs/dele';
import { entryFieldFor } from '@/lib/exams/scoreEntry';

const variant = DELE.variants[0];
const reading = variant.sections.find((s) => s.skill === 'reading')!;
const readingMax = entryFieldFor(reading).max;

describe('ScoreEntryCard', () => {
  it('says next to the box what is wrong, and why Save is off', async () => {
    const user = userEvent.setup();
    render(<ScoreEntryCard exam={DELE} variant={variant} />);
    const box = screen.getByLabelText(new RegExp(reading.title));

    await user.type(box, String(readingMax + 1));
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(
      expect.stringContaining(`exams.entry.errorCorrect`),
    );
    expect(screen.getByText('exams.entry.errorCorrect')).toBeInTheDocument();
    expect(screen.getByText('exams.entry.fixToSave')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'exams.entry.save' })).toBeDisabled();

    await user.clear(box);
    await user.type(box, String(readingMax));
    expect(box).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByText('exams.entry.errorCorrect')).not.toBeInTheDocument();
    expect(screen.queryByText('exams.entry.fixToSave')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'exams.entry.save' })).toBeEnabled();
  });

  it('does not pass over text that is not a number', async () => {
    const user = userEvent.setup();
    render(<ScoreEntryCard exam={DELE} variant={variant} />);
    await user.type(screen.getByLabelText(new RegExp(reading.title)), 'abc');
    expect(screen.getByText('exams.entry.errorCorrect')).toBeInTheDocument();
  });
});
