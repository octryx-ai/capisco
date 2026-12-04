/** Verify the supplied account actions, keyboard navigation and dismissal behaviour. */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  // As i18next does: with no entry in the database the English default from
  // the call applies, and the placeholders are filled from the options.
  useTranslation: () => ({
    t: (key: string, fallback?: unknown, options?: Record<string, unknown>) => {
      const text = typeof fallback === 'string' ? fallback : key;
      const values = (typeof fallback === 'object' && fallback !== null ? fallback : options) as
        Record<string, unknown> | undefined;
      if (!values) return text;
      return text.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(values[name] ?? ''));
    }
  })
}));

import UserMenu, { UserMenuItem } from '../UserMenu';

const chosen: string[] = [];

const items = (): UserMenuItem[] => [
  { id: 'look', label: 'Look at it', to: '/somewhere' },
  { id: 'change', label: 'Change it', to: '/elsewhere' },
  { id: 'leave', label: 'Leave', tone: 'danger', separatorBefore: true, onSelect: () => chosen.push('leave') }
];

const show = (user: Record<string, unknown> = { username: 'kim' }, list = items()) =>
  render(
    <MemoryRouter>
      <UserMenu user={user} items={list} />
    </MemoryRouter>
  );

const trigger = () => screen.getByTestId('user-menu-trigger');
const rows = () => screen.getAllByRole('menuitem');

beforeEach(() => {
  chosen.length = 0;
});

describe('UserMenu', () => {
  it('says whose account it is - in the accessible name, not only in the picture', () => {
    show({ firstName: 'Kim', lastName: 'Rossi', username: 'kim' });

    // The visible letter is one character; the name has to reach a screen
    // reader all the same.
    expect(trigger().getAttribute('aria-label')).toContain('Kim Rossi');
    expect(trigger().textContent).toBe('K');
  });

  it('falls back to the login name when there is no real name', () => {
    show({ username: 'kim' });
    expect(trigger().getAttribute('aria-label')).toContain('kim');
    expect(trigger().textContent).toBe('K');
  });

  it('keeps quiet until it is asked', () => {
    show();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('opens on a click and offers every action it was given', () => {
    show();
    fireEvent.click(trigger());

    expect(screen.getByRole('menu')).toBeTruthy();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(rows().map((row) => row.textContent)).toEqual(['Look at it', 'Change it', 'Leave']);
  });

  it('takes an address to a link and an action to a button', () => {
    show();
    fireEvent.click(trigger());

    expect(screen.getByTestId('user-menu-look').getAttribute('href')).toBe('/somewhere');
    expect(screen.getByTestId('user-menu-change').getAttribute('href')).toBe('/elsewhere');
    expect(screen.getByTestId('user-menu-leave').tagName).toBe('BUTTON');
  });

  it('runs the chosen action and closes afterwards', () => {
    show();
    fireEvent.click(trigger());
    fireEvent.click(screen.getByTestId('user-menu-leave'));

    expect(chosen).toEqual(['leave']);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on Escape and gives the focus back to the trigger', () => {
    show();
    fireEvent.click(trigger());
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    // Without this the focus would fall to the page body and a keyboard user
    // would have to tab in from the very top again.
    expect(document.activeElement).toBe(trigger());
  });

  it('closes on a click outside', () => {
    show();
    fireEvent.click(trigger());
    fireEvent.mouseDown(document.body);

    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('stays open on a click inside itself', () => {
    show();
    fireEvent.click(trigger());
    fireEvent.mouseDown(screen.getByRole('menu'));

    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('opens downwards on the down key, at the first row', () => {
    show();
    fireEvent.keyDown(trigger(), { key: 'ArrowDown' });

    expect(screen.getByRole('menu')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId('user-menu-look'));
  });

  it('opens upwards on the up key, at the last row', () => {
    show();
    fireEvent.keyDown(trigger(), { key: 'ArrowUp' });

    expect(document.activeElement).toBe(screen.getByTestId('user-menu-leave'));
  });

  it('walks the rows with the arrow keys and wraps around', () => {
    show();
    fireEvent.click(trigger());
    const menu = screen.getByRole('menu');

    expect(document.activeElement).toBe(screen.getByTestId('user-menu-look'));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByTestId('user-menu-change'));
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByTestId('user-menu-leave'));
    // Past the last row it starts again at the top instead of stopping dead.
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByTestId('user-menu-look'));
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(screen.getByTestId('user-menu-leave'));
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(screen.getByTestId('user-menu-look'));
  });

  it('leaves the rows in the tab order and closes once the focus has left', () => {
    show();
    fireEvent.click(trigger());

    // Tab is not swallowed: every row can be reached with it, which is why
    // none of them is taken out of the tab order.
    expect(rows().some((row) => row.getAttribute('tabindex') === '-1')).toBe(false);

    // Tabbing past the last row moves the focus out of the menu - the menu then
    // has no reason to stay open, and must not pull the focus back either.
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    fireEvent.blur(screen.getByTestId('user-menu-leave'), { relatedTarget: outside });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).not.toBe(trigger());
  });

  it('names the menu after the trigger, so it is not an unlabelled box', () => {
    show({ username: 'kim' });
    fireEvent.click(trigger());

    expect(screen.getByRole('menu').getAttribute('aria-labelledby')).toBe(trigger().getAttribute('id'));
  });

  it('shows the same actions whoever is signed in - nothing here is role-gated', () => {
    // The rights decide what the APPLICATION puts into the list; the menu
    // itself knows no roles and must not quietly invent a difference.
    const asAdmin = show({ username: 'kim', roles: ['ROLE_ADMIN'] });
    fireEvent.click(trigger());
    const forAdmin = rows().map((row) => row.textContent);
    asAdmin.unmount();

    show({ username: 'kim', roles: ['ROLE_USER'] });
    fireEvent.click(trigger());
    expect(rows().map((row) => row.textContent)).toEqual(forAdmin);
  });

  it('survives a user that is not there yet', () => {
    // Between the reload and the answer from the session endpoint there is no
    // user - the header is already standing.
    render(
      <MemoryRouter>
        <UserMenu user={null} items={items()} />
      </MemoryRouter>
    );

    expect(trigger().textContent).toBe('?');
    // Not "Account menu for " with a hole where the name should be.
    expect(trigger().getAttribute('aria-label')).toBe('Account menu');
    fireEvent.click(trigger());
    expect(rows()).toHaveLength(3);
  });
});
