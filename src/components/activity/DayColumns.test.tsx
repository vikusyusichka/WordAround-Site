import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import '@/lib/i18n';
import { DayColumns } from '@/components/activity/DayColumns';

const perDay = [
  { day: '2026-12-05', activeSec: 600, exercises: 2 },
  { day: '2026-12-06', activeSec: 0, exercises: 0 },
  { day: '2026-12-07', activeSec: 1200, exercises: 3 },
];

/* The line under the chart: the selected day, written out (QA: on a phone the
   tooltip vanished when the finger lifted). */
const dayLine = () => screen.getByText((_, el) => el?.tagName === 'P' && /exercise/.test(el.textContent ?? ''));

describe('DayColumns', () => {
  it('writes out the last day under the chart until another is picked', () => {
    render(<DayColumns perDay={perDay} />);
    expect(dayLine().textContent).toMatch(/3 exercises/);
  });

  it('writes out the day that was tapped, and marks its column', () => {
    render(<DayColumns perDay={perDay} />);
    const columns = screen.getAllByRole('button');
    fireEvent.click(columns[0]);
    expect(dayLine().textContent).toMatch(/2 exercises/);
    expect(columns[0].getAttribute('aria-pressed')).toBe('true');
    expect(columns[2].getAttribute('aria-pressed')).toBe('false');
  });
});
