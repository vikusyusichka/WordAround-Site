/* The phone top bar shows the learner's own avatar — their photo, or their
   initials on their colour — instead of a generic person glyph (QA). */
import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({
  value: {
    state: { kind: 'authenticated', user: { photoURL: null as string | null } },
    currentName: 'Anna Kovalenko' as string | null,
    currentEmail: 'anna@example.com',
  },
}));

vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => string }) =>
    select({ location: { pathname: '/profile' } }),
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/stores/sessionStore', () => ({
  useSessionStore: <T,>(select: (s: typeof session.value) => T) => select(session.value),
}));
vi.mock('@/components/shell/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('@/components/home/HomeQuickBar', () => ({ HomeQuickBar: () => null }));

import '@/lib/i18n';
import { MobileNav } from './MobileNav';

beforeEach(() => {
  session.value.state.user.photoURL = null;
  session.value.currentName = 'Anna Kovalenko';
});

describe('MobileNav profile button', () => {
  it('shows the profile photo when there is one', () => {
    session.value.state.user.photoURL = 'https://storage.example/avatar.jpg?v=2';
    render(<MobileNav />);
    const link = screen.getByRole('link', { name: 'Profile' });
    expect(link).toHaveAttribute('href', '/profile');
    expect(link.querySelector('img')).toHaveAttribute(
      'src',
      'https://storage.example/avatar.jpg?v=2',
    );
  });

  it('shows the initials when there is no photo', () => {
    render(<MobileNav />);
    const link = screen.getByRole('link', { name: 'Profile' });
    expect(link.querySelector('img')).toBeNull();
    expect(link).toHaveTextContent('AK');
  });

  it('falls back to the initials when the photo cannot be loaded', () => {
    session.value.state.user.photoURL = 'https://storage.example/gone.jpg';
    render(<MobileNav />);
    const link = screen.getByRole('link', { name: 'Profile' });
    fireEvent.error(link.querySelector('img')!);
    expect(link).toHaveTextContent('AK');
  });
});
