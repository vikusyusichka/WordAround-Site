import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  sets: [] as unknown[],
  shared: new Map<string, unknown>(),
  classAssignments: [] as unknown[],
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
  }: {
    children: ReactNode;
    to: string;
    params: Record<string, string>;
    search?: Record<string, string>;
  }) => (
    <a
      href={
        Object.entries(params).reduce((path, [k, v]) => path.replace(`$${k}`, v), to) +
        (search ? `?${new URLSearchParams(search)}` : '')
      }
    >
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));
vi.mock('@/hooks/useSets', () => ({ useSetsQuery: () => ({ data: mocks.sets, isLoading: false, isError: false }) }));
vi.mock('@/hooks/useFolders', () => ({ useFoldersQuery: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/hooks/useCustomTests', () => ({ useMyTests: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/hooks/useSharedSets', () => ({ useMySharedSets: () => ({ data: mocks.shared }) }));
vi.mock('@/hooks/useSharedFolders', () => ({ useMySharedFolders: () => ({ data: new Map() }) }));
vi.mock('@/hooks/useAssignments', () => ({
  useCreateAssignment: () => ({ mutate: mocks.mutate, isPending: false, isError: false }),
  useClassAssignments: () => ({ data: mocks.classAssignments, isError: false, refetch: vi.fn() }),
  useDeleteAssignment: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useStudentsEvents: () => new Map(),
}));

import '@/lib/i18n';
import type { Assignment, AssignmentProgress } from '@/lib/assignments/model';
import { addDays, todayIso } from '@/lib/calendar';
import type { FlashcardSet } from '@/lib/models';

import { AssignmentForm } from './AssignmentForm';
import { StudentAssignmentCard } from './StudentAssignmentCard';
import { TeacherAssignments } from './TeacherAssignments';

const set = (id: string, title: string): FlashcardSet => ({
  id,
  ownerUID: 't1',
  ownerEmail: '',
  title,
  description: '',
  privacy: 'Private',
  colorHex: '#4169F5',
  icon: { type: 'systemName', value: 'star' },
  cards: [{ id: 'c', word: 'a', translation: 'b', example: '' }],
  createdAt: 0,
  updatedAt: 0,
});

beforeEach(() => {
  mocks.mutate.mockReset();
  mocks.sets = [set('s1', 'Irregular verbs'), set('s2', 'Food')];
  mocks.shared = new Map([['s2', {}]]);
});

describe('giving work', () => {
  it('asks for something to practise first', async () => {
    render(<AssignmentForm classId="c1" onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Assign' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a set');
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('warns that a private set will be shared by link', async () => {
    render(<AssignmentForm classId="c1" onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole('radio', { name: /Food/ }));
    expect(screen.queryByText(/This set is private/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Irregular verbs/ }));
    expect(screen.getByText(/This set is private/)).toBeInTheDocument();
  });

  it('finds a set by part of its name', async () => {
    render(<AssignmentForm classId="c1" onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByRole('searchbox'), 'verb');
    const list = screen.getByRole('radiogroup', { name: 'Choose a set' });
    expect(within(list).getAllByRole('radio')).toHaveLength(1);
  });

  it('sends the way, the count, the score and the end of the due day', async () => {
    render(<AssignmentForm classId="c1" onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole('radio', { name: /Irregular verbs/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Test' }));
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('button', { name: '80%' }));
    await userEvent.type(screen.getByPlaceholderText(/Focus on/), 'Do it twice');
    await userEvent.click(screen.getByRole('button', { name: 'Assign' }));

    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    const [input] = mocks.mutate.mock.calls[0]!;
    expect(input).toMatchObject({ mode: 'setTest', count: 4, minPercent: 80, minQuestions: 50, note: 'Do it twice' });
    expect(input.target).toMatchObject({ type: 'set', set: { id: 's1' } });
    const due = new Date(input.dueAt);
    expect(due.getHours()).toBe(23);
    expect(todayIso(due)).toBe(addDays(todayIso(), 7));
  });

  /* QA: a test of one question counted as the homework. */
  it('asks a test for a number of questions, no more than the set has', async () => {
    const big = set('s3', 'Animals');
    big.cards = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, word: `w${i}`, translation: `t${i}`, example: '' }));
    mocks.sets = [big];
    render(<AssignmentForm classId="c1" onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole('radio', { name: /Animals/ }));
    expect(screen.queryByText('Minimum questions')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Test' }));
    expect(screen.getByText('Minimum questions')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '20' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All (12)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '10' }));
    await userEvent.click(screen.getByRole('button', { name: 'Assign' }));
    expect(mocks.mutate.mock.calls[0]![0]).toMatchObject({ mode: 'setTest', minQuestions: 10 });
  });
});

describe('the student’s card', () => {
  const assignment: Assignment = {
    id: 'a1',
    classId: 'c1',
    type: 'set',
    targetId: 's1',
    title: 'Irregular verbs',
    sets: [{ id: 's1', title: 'Irregular verbs' }],
    mode: 'memorize',
    count: 3,
    minPercent: null,
    minQuestions: null,
    dueAt: Date.now() + 86_400_000,
    createdAt: 0,
    note: 'Slowly!',
  };
  const progress = (over: Partial<AssignmentProgress>): AssignmentProgress => ({
    done: 1,
    needed: 3,
    completedAt: null,
    status: 'open',
    bestPercent: null,
    bestQuestions: null,
    cards: null,
    ...over,
  });

  it('says what to do, how far along it is, and starts in the right place', () => {
    render(
      <ul>
        <StudentAssignmentCard assignment={assignment} progress={progress({})} />
      </ul>,
    );
    expect(screen.getByText('Memorize · 3 times')).toBeInTheDocument();
    expect(screen.getByText('Slowly!')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('link', { name: /Start/ })).toHaveAttribute('href', '/sets/s1/memorize');
  });

  it('shows when it is overdue', () => {
    render(
      <ul>
        <StudentAssignmentCard assignment={assignment} progress={progress({ status: 'overdue' })} />
      </ul>,
    );
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('shows a test’s best result with how much of the set it checked', () => {
    const test: Assignment = { ...assignment, mode: 'setTest', count: 1, minPercent: 100, minQuestions: 50 };
    render(
      <ul>
        <StudentAssignmentCard
          assignment={test}
          progress={progress({ bestPercent: 100, bestQuestions: 1, cards: 20 })}
        />
      </ul>,
    );
    expect(screen.getByText('Test · 1 time · every card · at least 100%')).toBeInTheDocument();
    expect(screen.getByText('Best: 100% · 1 of 20 cards checked')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start/ })).toHaveAttribute('href', '/sets/s1/test?class=c1&assignment=a1');
  });
});

describe('the teacher’s list', () => {
  it('shows the start of each note while closed, so two on the same set read apart', async () => {
    const base: Assignment = {
      id: 'a1',
      classId: 'c1',
      type: 'set',
      targetId: 's1',
      title: 'Irregular verbs',
      sets: [{ id: 's1', title: 'Irregular verbs' }],
      mode: 'any',
      count: 1,
      minPercent: null,
      minQuestions: null,
      dueAt: Date.now() + 86_400_000,
      createdAt: 0,
      note: 'Week 1:\nthe first ten verbs',
    };
    mocks.classAssignments = [base, { ...base, id: 'a2', createdAt: 1, note: 'Week 2: revision' }];
    render(<TeacherAssignments classId="c1" members={[]} />);

    const previews = screen.getAllByTestId('assignment-note-preview');
    expect(previews.map((p) => p.textContent).sort()).toEqual(['Week 1: the first ten verbs', 'Week 2: revision']);

    /* Opened, the note shows in full instead. */
    const first = previews.find((p) => p.textContent?.startsWith('Week 1'))!;
    await userEvent.click(first.closest('button')!);
    expect(screen.getAllByTestId('assignment-note-preview')).toHaveLength(1);
    expect(screen.getByText(/the first ten verbs/)).toBeInTheDocument();
  });
});
