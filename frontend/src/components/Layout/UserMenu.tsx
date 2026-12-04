import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/** The avatar initial identifies the account and its accessible name gives the full name. The portal places the menu above editor popovers and below modal dialogs. */

export interface UserMenuUser {
  username?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

export interface UserMenuItem {
  /** Stable key, also used as the test id of the row. */
  id: string;
  /** The visible label - already translated by the caller. */
  label: string;
  icon?: React.ReactNode;
  /** A target address: the row becomes a link. */
  to?: string;
  /** An action: the row becomes a button. Both together: the link wins. */
  onSelect?: () => void;
  /** `danger` marks the way out - the only row that is not neutral. */
  tone?: 'default' | 'danger';
  /** Draw a separator above this row. */
  separatorBefore?: boolean;
}

export interface UserMenuProps {
  user?: UserMenuUser | null;
  items: UserMenuItem[];
}

/** The name to show: the real name if there is one, otherwise the login name. */
export const displayName = (user?: UserMenuUser | null): string => {
  const full = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  return full || user?.username || '';
};

/** The letter on the disc. Only ever one, and always in upper case. */
const initial = (name: string): string => (name ? name.trim().charAt(0).toUpperCase() : '?');

/** The distance between the trigger and the menu, in pixels. */
const GAP = 8;

const UserMenu: React.FC<UserMenuProps> = ({ user, items }) => {
  const { t } = useTranslation(['translation', 'common']);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  /** Which row to focus once the menu is on screen: 0 = first, -1 = last. */
  const focusWanted = useRef<number | null>(null);

  const id = useId();
  const triggerId = `user-menu-trigger-${id}`;
  const menuId = `user-menu-${id}`;

  const name = displayName(user);
  /*
   * The name belongs in the accessible name - a single letter names nobody.
   * Between a reload and the answer from the session endpoint there is no name
   * yet; then the button says what it is instead of naming an empty somebody.
   */
  const label = name ? t('app.userMenu.trigger', 'Account menu for {{name}}', { name }) : t('app.userMenu.triggerUnnamed', 'Account menu');

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openWith = useCallback((focusIndex: number) => {
    focusWanted.current = focusIndex;
    setOpen(true);
  }, []);

  /*
   * The menu hangs off the body, so it has to be told where the trigger is.
   * Measured after the layout, not during the click: at click time the menu is
   * not on screen yet, and its own width decides where its right edge lands.
   */
  const measure = useCallback(() => {
    const box = triggerRef.current?.getBoundingClientRect();
    if (!box) return;
    setPosition({ top: box.bottom + GAP, right: Math.max(0, window.innerWidth - box.right) });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
  }, [open, measure]);

  // Move the focus into the menu once it exists in the DOM.
  useEffect(() => {
    if (!open) return;
    const wanted = focusWanted.current;
    focusWanted.current = null;
    if (wanted === null) return;
    const rows = itemRefs.current.filter(Boolean) as HTMLElement[];
    const target = wanted < 0 ? rows[rows.length - 1] : rows[wanted];
    target?.focus();
  }, [open, items]);

  // A click anywhere outside closes - without taking the focus away from
  // whatever the user just clicked on.
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      close(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('touchstart', outside);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('touchstart', outside);
    };
  }, [open, close]);

  // The trigger's position is fixed to the window; if the window changes, the
  // menu has to follow it rather than stand next to it.
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, measure]);

  const focusRow = (index: number) => {
    const rows = itemRefs.current.filter(Boolean) as HTMLElement[];
    if (rows.length === 0) return;
    const wrapped = (index + rows.length) % rows.length;
    rows[wrapped]?.focus();
  };

  const currentRow = () => {
    const rows = itemRefs.current.filter(Boolean) as HTMLElement[];
    return rows.indexOf(document.activeElement as HTMLElement);
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openWith(0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openWith(-1);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close(true);
    }
  };

  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        close(true);
        break;
      case 'ArrowDown':
        event.preventDefault();
        focusRow(currentRow() + 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusRow(currentRow() - 1);
        break;
      case 'Home':
        event.preventDefault();
        focusRow(0);
        break;
      case 'End':
        event.preventDefault();
        focusRow(-1);
        break;
      default:
        break;
    }
  };

  /*
   * Tab is deliberately NOT swallowed: the rows keep their place in the tab
   * order, so tabbing walks through them like arrowing does. Once the focus
   * leaves the menu the menu has no reason to stay open - but it must not pull
   * the focus back, or Tab could never leave.
   */
  const onMenuBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && (menuRef.current?.contains(next) || triggerRef.current?.contains(next))) return;
    setOpen(false);
  };

  const activate = (item: UserMenuItem) => {
    close(true);
    item.onSelect?.();
  };

  const rowClasses = (tone: UserMenuItem['tone']) =>
    [
      'w-full flex items-center gap-2 px-3 py-2 text-sm text-left rounded',
      'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]',
      tone === 'danger'
        ? 'text-red-700 hover:bg-red-50 dark:hover:bg-red-900/30 focus-visible:outline-red-700 dark:focus-visible:outline-red-300'
        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300'
    ].join(' ');

  const menu = (
    <div
      ref={menuRef}
      id={menuId}
      role="menu"
      aria-labelledby={triggerId}
      data-testid="user-menu"
      onKeyDown={onMenuKeyDown}
      onBlur={onMenuBlur}
      // eslint-disable-next-line house/no-loose-chrome -- a dropdown floats above the page - that is what the shadow is for
      className="fixed w-56 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg overflow-hidden"
      /*
       * Only the placement is set here, and only in numbers the layout provides
       * - no colour, so the house rule about backgrounds has nothing to guard.
       * On the layer see the note at the top of the file.
       */
      style={{ top: position?.top ?? 0, right: position?.right ?? 0, zIndex: 1200 }}
    >
      {name && (
        <div className="px-3 py-2 border-b border-gray-200 dark:border-gray-700">
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate" data-testid="user-menu-name">
            {name}
          </p>
          {user?.username && user.username !== name && <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user.username}</p>}
        </div>
      )}
      <div className="p-1">
        {items.map((item, index) => {
          const keep = (element: HTMLElement | null) => {
            itemRefs.current[index] = element;
          };
          const separator =
            item.separatorBefore && index > 0 ? <div key={`${item.id}-separator`} className="my-1 border-t border-gray-200 dark:border-gray-700" /> : null;

          const row = item.to ? (
            <Link
              key={item.id}
              ref={keep as React.Ref<HTMLAnchorElement>}
              to={item.to}
              role="menuitem"
              data-testid={`user-menu-${item.id}`}
              className={rowClasses(item.tone)}
              onClick={() => activate(item)}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          ) : (
            <button
              key={item.id}
              ref={keep as React.Ref<HTMLButtonElement>}
              type="button"
              role="menuitem"
              data-testid={`user-menu-${item.id}`}
              className={rowClasses(item.tone)}
              onClick={() => activate(item)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );

          return separator ? (
            <React.Fragment key={item.id}>
              {separator}
              {row}
            </React.Fragment>
          ) : (
            row
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        data-testid="user-menu-trigger"
        onClick={() => (open ? close(false) : openWith(0))}
        onKeyDown={onTriggerKeyDown}
        className={[
          'h-8 w-8 rounded-full flex items-center justify-center text-sm font-semibold',
          // The disc carries a background, so it carries its text colour with it -
          // measured 6.70:1 light and 8.15:1 dark for the letter, and 6.70 / 7.85
          // for the disc against the header behind it.
          'bg-blue-700 text-white dark:bg-blue-300 dark:text-blue-950',
          'hover:bg-blue-800 dark:hover:bg-blue-200',
          // An outline with a gap instead of a ring: the gap shows the header's
          // own background, so the indicator needs no second colour that could
          // go stale next to it.
          'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
          'focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300'
        ].join(' ')}
      >
        <span aria-hidden="true">{initial(name)}</span>
      </button>
      {open && typeof document !== 'undefined' && createPortal(menu, document.body)}
    </div>
  );
};

export default UserMenu;
