import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children, to, params }: { children: ReactNode; to: string; params: Record<string, string> }) => (
    <a href={Object.entries(params).reduce((path, [k, v]) => path.replace(`$${k}`, v), to)}>{children}</a>
  ),
}));

import '@/lib/i18n';
import type { ActivitySummary } from '@/lib/activity/summary';
import type { ClassMember } from '@/lib/classes/model';

import { ClassRoster, type StudentStats } from './ClassRoster';
import { ConsentDetails } from './ConsentDetails';
import { JoinCodeForm } from './JoinCodeForm';

beforeEach(() => navigate.mockReset());

describe('joining with a code', () => {
  it('goes to the join screen with the code tidied up', async () => {
    render(<JoinCodeForm />);
    await userEvent.type(screen.getByLabelText('Class code'), 'k7m-2qx');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(navigate).toHaveBeenCalledWith({ to: '/join/$code', params: { code: 'K7M2QX' } });
  });

  it('says what a code looks like instead of going nowhere', async () => {
    render(<JoinCodeForm />);
    await userEvent.type(screen.getByLabelText('Class code'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('A class code is 6 letters and numbers.');
  });
});

describe('what the teacher sees', () => {
  it('is spelled out before joining, both what they see and what they don’t', () => {
    render(<ConsentDetails teacherName="Ms K" />);
    expect(screen.getByRole('heading', { name: 'Ms K will see' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "Ms K won't see" })).toBeInTheDocument();
    expect(screen.getByText(/Every exercise you finish/)).toBeInTheDocument();
    expect(screen.getByText(/Other students in the class don't see you/)).toBeInTheDocument();
  });

  it('reads in the present once the student is in the class', () => {
    render(<ConsentDetails teacherName="Ms K" joined />);
    expect(screen.getByRole('heading', { name: 'Ms K sees' })).toBeInTheDocument();
  });
});

describe('the teacher’s table of students', () => {
  const members: ClassMember[] = [
    { uid: 'u1', name: 'Ann', joinedAt: 0 },
    { uid: 'u2', name: 'Bob', joinedAt: 0 },
  ];
  const summary: ActivitySummary = {
    activeSec: 3900,
    exercises: 12,
    words: 0,
    averagePercent: 84,
    activeDays: 3,
    perDay: Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-0${i + 1}`, activeSec: 0, exercises: 0 })),
    areas: [],
    sets: [{ refId: 's1', title: 'Verbs', count: 5, byKind: {}, bestTestPercent: null, lastAt: 0 }],
  };
  const onRangeChange = vi.fn();
  const renderRoster = (stats: Map<string, StudentStats>) =>
    render(
      <ClassRoster
        classId="c1"
        members={members}
        isError={false}
        onRetry={vi.fn()}
        range="week"
        onRangeChange={onRangeChange}
        stats={stats}
        showWork
        removingUid={null}
        removeFailed={false}
        onRemove={vi.fn()}
      />,
    );

  it('shows what each student did in the period and opens their page', () => {
    renderRoster(new Map([['u1', { activity: summary, work: { done: 2, total: 3, overdue: 0 } }]]));
    const ann = screen.getByRole('row', { name: /Ann/ });
    expect(within(ann).getByText('1 h 5 min')).toBeInTheDocument();
    expect(within(ann).getByText('5 times')).toBeInTheDocument();
    expect(within(ann).getByText('84%')).toBeInTheDocument();
    expect(within(ann).getByText('2 of 3')).toBeInTheDocument();
    expect(within(ann).getByRole('link', { name: /Ann/ })).toHaveAttribute('href', '/classes/c1/students/u1');
  });

  it('says so when a student’s practice can’t be seen', () => {
    renderRoster(new Map([['u2', { activity: null, work: null }]]));
    const bob = screen.getByRole('row', { name: /Bob/ });
    expect(within(bob).getAllByText("Can't see their practice").length).toBeGreaterThan(0);
    expect(within(bob).queryByText('84%')).not.toBeInTheDocument();
  });

  it('changes the period', async () => {
    renderRoster(new Map());
    await userEvent.click(screen.getByRole('button', { name: '30 days' }));
    expect(onRangeChange).toHaveBeenCalledWith('month');
  });
});
