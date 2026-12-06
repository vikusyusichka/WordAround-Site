/* The top of Home: Discover is a search field now, not a tile that opens a
   page with a second field; My stats and Classes are icons without words. */
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.hoisted(() => vi.fn());

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

import '@/lib/i18n';
import { HomeQuickBar } from './HomeQuickBar';
import { DISCOVER_QUERY_MAX } from '@/lib/discoverService';

beforeEach(() => navigate.mockReset());

describe('HomeQuickBar', () => {
  it('opens Discover with what was typed when Enter is pressed', async () => {
    const user = userEvent.setup();
    render(<HomeQuickBar compact />);
    const field = screen.getByRole('searchbox', { name: 'Search public sets, folders and tests' });
    expect(field).toHaveAttribute('placeholder', 'Search');

    await user.type(field, '  irregular verbs {Enter}');
    expect(navigate).toHaveBeenCalledWith({ to: '/discover', search: { q: 'irregular verbs' } });
  });

  it('opens Discover as it is when nothing was typed', async () => {
    const user = userEvent.setup();
    render(<HomeQuickBar />);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(navigate).toHaveBeenCalledWith({ to: '/discover', search: { q: undefined } });
  });

  it('takes no more than the Discover search allows', () => {
    render(<HomeQuickBar />);
    expect(screen.getByRole('searchbox')).toHaveAttribute('maxLength', String(DISCOVER_QUERY_MAX));
  });

  it('shows My stats and Classes as named icons, and no Discover link', () => {
    render(<HomeQuickBar compact />);
    expect(screen.getByRole('link', { name: 'My stats' })).toHaveAttribute('href', '/stats');
    expect(screen.getByRole('link', { name: 'Classes' })).toHaveAttribute('href', '/classes');
    expect(screen.queryByRole('link', { name: 'Discover' })).not.toBeInTheDocument();
    /* Icons only: the names are for screen readers and the tooltip. */
    expect(screen.queryByText('My stats')).not.toBeInTheDocument();
  });
});
