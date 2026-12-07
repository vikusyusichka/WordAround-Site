import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { DatePicker } from '@/components/shell/DatePicker';

const label = (iso: string) =>
  new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00`));

/* QA: a due date in the past could be picked, and was only refused after
   pressing Assign. */
describe('DatePicker with a first day', () => {
  it('shows earlier days but does not pick them', () => {
    const onChange = vi.fn();
    render(<DatePicker value="2026-12-10" onChange={onChange} label="Due date" min="2026-12-07" />);
    fireEvent.click(screen.getByRole('button', { name: /Due date/ }));

    const past = screen.getByRole('button', { name: label('2026-12-05') });
    expect(past).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(past);
    expect(onChange).not.toHaveBeenCalled();

    const first = screen.getByRole('button', { name: label('2026-12-07') });
    expect(first).not.toHaveAttribute('aria-disabled');
    fireEvent.click(first);
    expect(onChange).toHaveBeenCalledWith('2026-12-07');
  });
});
