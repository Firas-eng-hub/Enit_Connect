/**
 * @vitest
 * Keyboard behaviour of Dropdown and Dialog
 */
import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '@/test/test-utils';
import { Dropdown, DropdownItem } from '@/shared/ui/Dropdown';
import { Dialog } from '@/shared/ui/Dialog';

describe('Dropdown', () => {
  const renderMenu = () =>
    renderWithProviders(
      <Dropdown trigger={<button type="button">Menu</button>}>
        <DropdownItem onClick={vi.fn()}>First</DropdownItem>
        <DropdownItem onClick={vi.fn()}>Second</DropdownItem>
      </Dropdown>
    );

  it('exposes menu semantics and moves focus with arrow keys', () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Menu' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const items = screen.getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(items[0]).toHaveFocus();
  });

  it('closes on Escape and returns focus to the trigger', () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Menu' });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe('Dialog', () => {
  it('closes on Escape using the latest onClose', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderWithProviders(
      <Dialog open onClose={first} title="T">
        <input aria-label="field" />
      </Dialog>
    );
    rerender(
      <Dialog open onClose={second} title="T">
        <input aria-label="field" />
      </Dialog>
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('keeps focus on an input when the parent re-renders', () => {
    const { rerender } = renderWithProviders(
      <Dialog open onClose={() => {}} title="T">
        <input aria-label="field" />
      </Dialog>
    );
    const input = screen.getByLabelText('field');
    input.focus();
    rerender(
      <Dialog open onClose={() => {}} title="T">
        <input aria-label="field" />
      </Dialog>
    );
    expect(input).toHaveFocus();
  });
});
