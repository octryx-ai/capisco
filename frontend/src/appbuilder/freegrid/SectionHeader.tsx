import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Copy, MoreHorizontal, Settings, Trash2 } from 'lucide-react';
import type { Container } from '../types';
import { resolveI18n } from '../utils/textResolve';
import { fitPopover } from '../components/common/ViewportPopover';
import { FOCUS_SECTION_TITLE } from './sections';

interface Props {
  container: Container;
  editMode: boolean;
  collapsed: boolean;
  titled: boolean;
  onToggle: () => void;
  tileCount: number;
  /** drag of a tile over the title bar: it would go to the end of this section */
  dropActive?: boolean;
  onRename?: (title: string | undefined) => void;
  onStartCollapsed?: (collapsed: boolean) => void;
  onSettings?: () => void;
  onClone?: () => void;
  onDelete?: () => void;
}

/**
 * A section's title bar: in view mode only with a title, showing the title and a fold button; in edit mode the title is
 * a field and a menu holds section-wide actions. While a tile is dragged, dropping on the bar moves it to the end of
 * the section.
 */
export const SectionHeader: React.FC<Props> = ({
  container,
  editMode,
  collapsed,
  titled,
  onToggle,
  tileCount,
  dropActive,
  onRename,
  onStartCollapsed,
  onSettings,
  onClone,
  onDelete
}) => {
  const { t } = useTranslation();
  const title = resolveI18n(container.sectionTitle || '', t);
  const count = t('freeGrid.tileCount', { defaultValue: '{{count}} tiles', count: tileCount });
  const fold = titled ? (
    <button
      type="button"
      className="apb-fg-head__fold"
      aria-expanded={!collapsed}
      aria-label={collapsed ? t('freeGrid.expand', { defaultValue: 'Show section' }) : t('freeGrid.collapse', { defaultValue: 'Fold section' })}
      title={collapsed ? t('freeGrid.expand', { defaultValue: 'Show section' }) : t('freeGrid.collapse', { defaultValue: 'Fold section' })}
      onClick={event => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <ChevronDown size={16} aria-hidden="true" />
    </button>
  ) : null;

  if (!editMode) {
    if (!titled) return null;
    return (
      <div className="apb-fg-head" data-collapsed={collapsed ? 'true' : undefined}>
        <h2 className="apb-fg-head__title">
          <button type="button" className="apb-fg-head__toggle" aria-expanded={!collapsed} onClick={onToggle}>
            <ChevronDown size={16} aria-hidden="true" className="apb-fg-head__chevron" />
            <span>{title}</span>
          </button>
        </h2>
        {collapsed && <span className="apb-fg-head__count">{count}</span>}
      </div>
    );
  }

  return (
    <div
      className="apb-fg-head apb-fg-head--edit"
      data-free-grid-header={container.id}
      data-collapsed={collapsed ? 'true' : undefined}
      data-drop={dropActive ? 'true' : undefined}
      onClick={event => event.stopPropagation()}
    >
      {fold}
      <TitleField container={container} onRename={onRename} />
      {collapsed && <span className="apb-fg-head__count">{count}</span>}
      {dropActive && <span className="apb-fg-head__drop">{t('freeGrid.dropToEnd', { defaultValue: 'Release: to the end of this section' })}</span>}
      <SectionMenu
        titled={titled}
        startCollapsed={!!container.sectionCollapsed}
        onStartCollapsed={onStartCollapsed}
        onSettings={onSettings}
        onClone={onClone}
        onDelete={onDelete}
      />
    </div>
  );
};

/** The title as a field: shows the title as readers see it, edits what is stored (a text or a t: key). */
const TitleField: React.FC<{ container: Container; onRename?: (title: string | undefined) => void }> = ({ container, onRename }) => {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const stored = container.sectionTitle || '';
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => {
    const focus = (event: Event) => {
      if ((event as CustomEvent<{ containerId: string }>).detail?.containerId === container.id) input.current?.focus();
    };
    document.addEventListener(FOCUS_SECTION_TITLE, focus);
    return () => document.removeEventListener(FOCUS_SECTION_TITLE, focus);
  }, [container.id]);
  const commit = () => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    if (next !== stored.trim()) onRename?.(next || undefined);
  };
  return (
    <input
      ref={input}
      className="apb-fg-head__input"
      type="text"
      disabled={!onRename}
      aria-label={t('freeGrid.titleLabel', { defaultValue: 'Section title' })}
      placeholder={t('freeGrid.titlePlaceholder', { defaultValue: 'Section without a title - name it to make it foldable' })}
      value={draft ?? resolveI18n(stored, t)}
      size={Math.max(
        8,
        Math.min(
          64,
          ((draft ?? resolveI18n(stored, t)) || t('freeGrid.titlePlaceholder', { defaultValue: 'Section without a title - name it to make it foldable' }))
            .length + 2
        )
      )}
      onFocus={() => setDraft(stored)}
      onChange={event => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          input.current?.blur();
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setDraft(null);
          requestAnimationFrame(() => input.current?.blur());
        }
      }}
    />
  );
};

const SectionMenu: React.FC<{
  titled: boolean;
  startCollapsed: boolean;
  onStartCollapsed?: (v: boolean) => void;
  onSettings?: () => void;
  onClone?: () => void;
  onDelete?: () => void;
}> = ({ titled, startCollapsed, onStartCollapsed, onSettings, onClone, onDelete }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: 'hidden' });
  const items = [
    titled && onStartCollapsed
      ? {
          key: 'start',
          icon: startCollapsed ? <Check size={14} /> : <span className="apb-fg-menu__blank" />,
          label: t('freeGrid.startCollapsed', { defaultValue: 'Starts folded for readers' }),
          run: () => onStartCollapsed(!startCollapsed),
          checked: startCollapsed
        }
      : null,
    onSettings ? { key: 'settings', icon: <Settings size={14} />, label: t('freeGrid.settings', { defaultValue: 'Section settings' }), run: onSettings } : null,
    onClone ? { key: 'clone', icon: <Copy size={14} />, label: t('freeGrid.duplicate', { defaultValue: 'Duplicate section' }), run: onClone } : null,
    onDelete
      ? { key: 'delete', icon: <Trash2 size={14} />, label: t('freeGrid.remove', { defaultValue: 'Remove section' }), run: onDelete, danger: true }
      : null
  ].filter(Boolean) as Array<{ key: string; icon: React.ReactNode; label: string; run: () => void; danger?: boolean; checked?: boolean }>;

  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const rect = button.current.getBoundingClientRect();
    const fitted = fitPopover(rect, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }, 260, items.length * 36 + 12);
    const left = Math.max(8, Math.min(rect.right - fitted.width, window.innerWidth - fitted.width - 8));
    setStyle({ position: 'fixed', top: fitted.top, left, width: fitted.width, maxHeight: fitted.maxHeight, zIndex: 1200 });
  }, [open, items.length]);
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]')?.focus();
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('mousedown', outside, true);
    return () => document.removeEventListener('mousedown', outside, true);
  }, [open]);
  if (items.length === 0) return null;
  const onMenuKey = (event: React.KeyboardEvent) => {
    const list = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') || []);
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => {
      event.preventDefault();
      list[(i + list.length) % list.length]?.focus();
    };
    if (event.key === 'ArrowDown') go(index + 1);
    else if (event.key === 'ArrowUp') go(index - 1);
    else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      setOpen(false);
      button.current?.focus();
    }
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="apb-fg-head__menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('freeGrid.menu', { defaultValue: 'Section menu' })}
        title={t('freeGrid.menu', { defaultValue: 'Section menu' })}
        onClick={event => {
          event.stopPropagation();
          setOpen(v => !v);
        }}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="menu"
            className="apb-tile-menu"
            style={style}
            onKeyDown={onMenuKey}
            onClick={event => event.stopPropagation()}
            aria-label={t('freeGrid.menu', { defaultValue: 'Section menu' })}
          >
            {items.map(item => (
              <button
                key={item.key}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                aria-checked={item.checked}
                tabIndex={-1}
                className={`apb-tile-menu__item${item.danger ? ' apb-tile-menu__item--danger' : ''}`}
                data-section-action={item.key}
                onClick={() => {
                  setOpen(false);
                  item.run();
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
