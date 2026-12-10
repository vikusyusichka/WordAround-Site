/* QA: a folder homework's set test offered 2 questions of 9 and never said a
   short test wouldn't count — the folder and set pages lost which homework
   the student came from. They now hand it on to the Test. */
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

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
        (search && Object.keys(search).length > 0 ? `?${new URLSearchParams(search)}` : '')
      }
    >
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

const sharedSet = {
  id: 's1',
  ownerId: 'teacher',
  ownerName: 'Teacher',
  title: 'Verbs',
  description: '',
  colorHex: '#4C6FFF',
  icon: { type: 'systemName', value: 'star.fill' },
  cards: [],
  cardCount: 9,
  visibility: 'link',
  sourceUpdatedAt: 1,
  sharedAt: 1,
  updatedAt: 1,
};

vi.mock('@/hooks/useSharedSets', () => ({
  useSharedSet: () => ({ data: sharedSet, isLoading: false, isError: false }),
  useSaveSharedCopy: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/useSharedFolders', () => ({
  useSharedFolder: () => ({
    data: {
      id: 'f1',
      ownerId: 'teacher',
      ownerName: 'Teacher',
      title: 'Unit 1',
      description: '',
      colorHex: '#4C6FFF',
      setIds: ['s1'],
      visibility: 'link',
      sharedAt: 1,
      updatedAt: 1,
    },
    isLoading: false,
    isError: false,
  }),
  useSharedFolderSets: () => ({ sets: [sharedSet], isLoading: false, isError: false }),
}));
vi.mock('@/hooks/useGoToSignIn', () => ({ useGoToSignIn: () => vi.fn() }));

import '@/lib/i18n';

import { SharedFolderPage } from './SharedFolderPage';
import { SharedSetPage } from './SharedSetPage';

const homework = { class: 'c1', assignment: 'a1' };

describe('a folder homework reaches the set test', () => {
  it('the folder opens each set with the homework', () => {
    render(<SharedFolderPage folderId="f1" homework={homework} />);
    expect(screen.getByRole('link', { name: /Verbs/ })).toHaveAttribute('href', '/s/s1?class=c1&assignment=a1');
  });

  it('the set’s Test keeps it', () => {
    render(<SharedSetPage setId="s1" homework={homework} />);
    expect(screen.getByRole('link', { name: /Test/ })).toHaveAttribute('href', '/sets/s1/test?class=c1&assignment=a1');
  });

  it('without homework, the links are plain', () => {
    render(<SharedSetPage setId="s1" />);
    expect(screen.getByRole('link', { name: /Test/ })).toHaveAttribute('href', '/sets/s1/test');
  });
});
