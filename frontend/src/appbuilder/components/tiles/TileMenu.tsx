import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Copy, FileOutput, Maximize2, MoreHorizontal, Pencil, Table2, Trash2 } from 'lucide-react';
import { fitPopover } from '../common/ViewportPopover';
import type { ContainerComponent } from '../../types';
import type { TileAction } from './tileEvents';
import { TileChromeContext, readsData, requestTileAction, tileMenuActions } from './tileEvents';
import './tiles.css';

const ICONS: Record<TileAction, React.ReactNode> = {
  edit: <Pencil size={14} aria-hidden="true" />,
  duplicate: <Copy size={14} aria-hidden="true" />,
  copyToPage: <FileOutput size={14} aria-hidden="true" />,
  fullscreen: <Maximize2 size={14} aria-hidden="true" />,
  data: <Table2 size={14} aria-hidden="true" />,
  remove: <Trash2 size={14} aria-hidden="true" />
};

export const useTileActionLabel = () => {
  const { t } = useTranslation();
  return (action: TileAction): string => ({
    edit: t('tiles.menu.edit', { defaultValue: 'Edit' }),
    duplicate: t('tiles.menu.duplicate', { defaultValue: 'Duplicate' }),
    copyToPage: t('tiles.menu.copyToPage', { defaultValue: 'Copy to another page …' }),
    fullscreen: t('tiles.menu.fullscreen', { defaultValue: 'View large' }),
    data: t('tiles.menu.data', { defaultValue: 'Show data' }),
    remove: t('tiles.menu.remove', { defaultValue: 'Remove' })
  }[action]);
};

interface Props {
  component: ContainerComponent;
  containerId: string;
  editMode: boolean;
  /** the button sits on a coloured strip (edit mode) - it takes the strip's text colour */
  onStrip?: boolean;
}

/**
 * A tile's "⋯" menu (edit, duplicate, copy, view large, show data, remove); view mode gets a reduced menu.
 * Keyboard: Enter/Space/ArrowDown opens, arrows move, Escape closes and refocuses the button.
 */
export const TileMenu: React.FC<Props> = ({ component, containerId, editMode, onStrip }) => {
  const { t } = useTranslation();
  const chrome = useContext(TileChromeContext);
  const label = useTileActionLabel();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: 'hidden' });
  const actions = tileMenuActions({ editMode, canEdit: chrome.canEdit, readsData: readsData(component.properties) });
  const menuId = `apb-tile-menu-${component.id}`;

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const rect = button.current.getBoundingClientRect();
    const fitted = fitPopover(rect, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }, 240, actions.length * 36 + 12);
    // right-aligned to the button: the button sits at the tile's right edge
    const left = Math.max(8, Math.min(rect.right - fitted.width, window.innerWidth - fitted.width - 8));
    setStyle({ position: 'fixed', top: fitted.top, left, width: fitted.width, maxHeight: fitted.maxHeight, zIndex: 1200 });
  }, [open, actions.length]);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    document.addEventListener('mousedown', outside, true);
    return () => document.removeEventListener('mousedown', outside, true);
  }, [open, close]);

  if (actions.length === 0) return null;

  const run = (action: TileAction) => {
    close(action !== 'remove');
    requestTileAction(action, component.id, containerId);
  };

  const onMenuKey = (event: React.KeyboardEvent) => {
    const items = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || []);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => { event.preventDefault(); items[(i + items.length) % items.length]?.focus(); };
    if (event.key === 'ArrowDown') go(index + 1);
    else if (event.key === 'ArrowUp') go(index - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(items.length - 1);
    else if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); close(); }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`apb-tile-menu-btn${onStrip ? ' apb-tile-menu-btn--strip' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('tiles.menu.open', { defaultValue: 'Tile menu' })}
        title={t('tiles.menu.open', { defaultValue: 'Tile menu' })}
        onClick={event => { event.stopPropagation(); setOpen(v => !v); }}
        onDoubleClick={event => event.stopPropagation()}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' && !open) { event.preventDefault(); event.stopPropagation(); setOpen(true); }
          // the tile's own shortcuts (E, Delete) do not fire from its menu button
          event.stopPropagation();
        }}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && createPortal(
        <div ref={panel} id={menuId} role="menu" aria-label={t('tiles.menu.open', { defaultValue: 'Tile menu' })}
          className="apb-tile-menu" style={style} onKeyDown={onMenuKey} onClick={event => event.stopPropagation()}>
          {actions.map(action => (
            <button key={action} type="button" role="menuitem" tabIndex={-1}
              className={`apb-tile-menu__item${action === 'remove' ? ' apb-tile-menu__item--danger' : ''}`}
              data-action={action}
              onClick={() => run(action)}>
              {ICONS[action]}<span>{label(action)}</span>
              {action === 'edit' && editMode && <kbd className="apb-tile-menu__key">E</kbd>}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  );
};
