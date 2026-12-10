/* The daily goal card, which is now also a square beside the streak on a
   phone. The square only hides and rearranges (CSS container queries, which
   jsdom does not apply), so these check the one thing it adds: the way back
   from a picked skill to the four. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/lib/i18n';
import { DailyGoalCard } from './DailyGoalCard';
import { readTodayGoal } from '@/lib/dailyGoal';

beforeEach(() => localStorage.clear());

describe('DailyGoalCard', () => {
  it('picks a skill, then an amount, and can change it again', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DailyGoalCard onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Listening' }));
    expect(screen.getByRole('button', { name: 'Listening' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: '15 min' }));

    expect(readTodayGoal()).toEqual({ skill: 'listening', target: 15 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByText('15 min')).toBeInTheDocument();

    /* One Change button beside the title, one under the goal for the square;
       CSS shows one of them. Change keeps the goal until a new one is set. */
    const [change] = screen.getAllByRole('button', { name: 'Change' });
    await user.click(change);
    expect(readTodayGoal()).toEqual({ skill: 'listening', target: 15 });
    await user.click(screen.getByRole('button', { name: 'Reading' }));
    await user.click(screen.getByRole('button', { name: '5 min' }));
    expect(readTodayGoal()).toEqual({ skill: 'reading', target: 5 });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  /* QA: Change → Reading → "Cancel: Reading" left no goal at all. */
  it('keeps the goal when a change is cancelled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DailyGoalCard onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Listening' }));
    await user.click(screen.getByRole('button', { name: '30 min' }));

    /* From a picked skill (the square's way back). */
    await user.click(screen.getAllByRole('button', { name: 'Change' })[0]);
    await user.click(screen.getByRole('button', { name: 'Reading' }));
    await user.click(screen.getByRole('button', { name: 'Cancel: Reading' }));
    expect(readTodayGoal()).toEqual({ skill: 'listening', target: 30 });
    expect(screen.getByText('30 min')).toBeInTheDocument();

    /* From the four skills (the header's Cancel). */
    await user.click(screen.getAllByRole('button', { name: 'Change' })[0]);
    await user.click(screen.getAllByRole('button', { name: 'Cancel' })[0]);
    expect(readTodayGoal()).toEqual({ skill: 'listening', target: 30 });
    expect(screen.getByText('30 min')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('goes back from a picked skill without setting a goal', async () => {
    const user = userEvent.setup();
    render(<DailyGoalCard />);
    await user.click(screen.getByRole('button', { name: 'Writing' }));
    expect(screen.getByRole('button', { name: '100 words' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel: Writing' }));
    expect(screen.queryByRole('button', { name: '100 words' })).not.toBeInTheDocument();
    expect(readTodayGoal()).toBeNull();
  });
});
