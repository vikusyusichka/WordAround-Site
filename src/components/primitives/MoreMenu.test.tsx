import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MoreMenu } from '@/components/primitives/MoreMenu';

const renderMenu = () => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(
    <MoreMenu
      label="More for gato"
      items={[
        { label: 'Edit card', onSelect: onEdit },
        { label: 'Delete card', onSelect: onDelete, destructive: true },
      ]}
    />,
  );
  return { onEdit, onDelete, button: screen.getByRole('button', { name: 'More for gato' }) };
};

describe('MoreMenu', () => {
  it('opens on tap with the first item focused, and runs the chosen one', () => {
    const { onDelete, button } = renderMenu();
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Edit card' }));

    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete card' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on Escape and gives focus back to its button', () => {
    const { onEdit, button } = renderMenu();
    fireEvent.click(button);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('moves between items with the arrow keys, wrapping round', () => {
    const { button } = renderMenu();
    fireEvent.click(button);
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Delete card' }));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Edit card' }));
  });

  it('shows nothing when there is nothing to offer', () => {
    render(<MoreMenu label="More" items={[]} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
