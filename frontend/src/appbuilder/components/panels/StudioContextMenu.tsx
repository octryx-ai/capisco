import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Maximize2,
  GitBranch,
  Columns,
  Copy,
  Clipboard,
  Plus,
  ArrowUp,
  ArrowDown,
  Hash,
  Trash2
} from 'lucide-react';

export interface StudioContextMenuState {
  x: number;
  y: number;
  targetKind: 'widget' | 'container';
  targetLabel: string;
  targetId: string;
}

interface StudioContextMenuProps {
  menu: StudioContextMenuState | null;
  hasClipboard: boolean;
  onClose: () => void;
  onFocusWidget?: () => void;
  onInspectLineage: () => void;
  onJumpToSplitCode: () => void;
  onDuplicate: () => void;
  onCopyWidget?: () => void;
  onPasteWidget?: () => void;
  onMove: (delta: -1 | 1) => void;
  onCopyId: () => void;
  onDelete: () => void;
}

export const StudioContextMenu: React.FC<StudioContextMenuProps> = ({
  menu,
  hasClipboard,
  onClose,
  onFocusWidget,
  onInspectLineage,
  onJumpToSplitCode,
  onDuplicate,
  onCopyWidget,
  onPasteWidget,
  onMove,
  onCopyId,
  onDelete
}) => {
  const { t } = useTranslation();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return undefined;
    const prevFocus = document.activeElement as HTMLElement | null;
    const firstItem = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    firstItem?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
        if (items.length === 0) return;
        e.preventDefault();
        const cur = items.indexOf(document.activeElement as HTMLElement);
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const next = items[(cur + delta + items.length) % items.length];
        next?.focus();
      }
    };
    const onClick = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
      prevFocus?.focus?.();
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const left = Math.min(menu.x, window.innerWidth - 236);
  const top = Math.min(menu.y, window.innerHeight - 320);

  const run = (fn?: () => void) => {
    onClose();
    fn?.();
  };

  return createPortal(
    <div
      ref={menuRef}
      className="ab-ctx-menu"
      style={{ left: Math.max(8, left), top: Math.max(8, top) }}
      role="menu"
      aria-label={t('studio.ctx.label', { defaultValue: 'Actions for {{name}}', name: menu.targetLabel })}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="ab-ctx-head">
        <span className="ab-ctx-title">{menu.targetLabel}</span>
        <span className="ab-ctx-id">#{menu.targetId}</span>
      </div>

      {menu.targetKind === 'widget' && onFocusWidget && (
        <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(onFocusWidget)}>
          <Maximize2 size={13} />
          <span>{t('studio.ctx.focusEditor', { defaultValue: 'Focus Editor' })}</span>
          <kbd className="ab-kbd">⇧F</kbd>
        </button>
      )}
      <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(onInspectLineage)}>
        <GitBranch size={13} />
        <span>{t('studio.ctx.inspectLineage', { defaultValue: 'Inspect in Lineage' })}</span>
      </button>
      <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(onJumpToSplitCode)}>
        <Columns size={13} />
        <span>{t('studio.ctx.revealCode', { defaultValue: 'Reveal in Split Code' })}</span>
      </button>

      <div className="ab-ctx-sep" />

      <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(onDuplicate)}>
        <Copy size={13} />
        <span>{t('studio.ctx.duplicate', { defaultValue: 'Duplicate' })}</span>
        <kbd className="ab-kbd">⌘D</kbd>
      </button>
      {menu.targetKind === 'widget' && onCopyWidget && (
        <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(onCopyWidget)}>
          <Clipboard size={13} />
          <span>{t('studio.ctx.copyWidget', { defaultValue: 'Copy widget' })}</span>
          <kbd className="ab-kbd">⌘C</kbd>
        </button>
      )}
      {hasClipboard && onPasteWidget && (
        <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(onPasteWidget)}>
          <Plus size={13} />
          <span>{t('studio.ctx.pasteWidget', { defaultValue: 'Paste widget' })}</span>
          <kbd className="ab-kbd">⌘V</kbd>
        </button>
      )}
      <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(() => onMove(-1))}>
        <ArrowUp size={13} />
        <span>{t('studio.ctx.moveUp', { defaultValue: 'Move up' })}</span>
        <kbd className="ab-kbd">⌥↑</kbd>
      </button>
      <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(() => onMove(1))}>
        <ArrowDown size={13} />
        <span>{t('studio.ctx.moveDown', { defaultValue: 'Move down' })}</span>
        <kbd className="ab-kbd">⌥↓</kbd>
      </button>

      <div className="ab-ctx-sep" />

      <button type="button" role="menuitem" className="ab-ctx-item" onClick={() => run(onCopyId)}>
        <Hash size={13} />
        <span>{t('studio.ctx.copyId', { defaultValue: 'Copy ID' })}</span>
      </button>
      <button type="button" role="menuitem" className="ab-ctx-item" data-danger="true" onClick={() => run(onDelete)}>
        <Trash2 size={13} />
        <span>{t('studio.ctx.delete', { defaultValue: 'Delete' })}</span>
        <kbd className="ab-kbd">⌫</kbd>
      </button>
    </div>,
    document.body
  );
};

export default StudioContextMenu;
