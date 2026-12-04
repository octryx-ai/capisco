import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Search,
  Sparkles,
  LayoutGrid,
  Zap,
  Plus,
  CornerDownLeft,
  X
} from 'lucide-react';
import { ComponentType } from '../../types';
import { SECTION_BLUEPRINTS, SectionBlueprint, blueprintText, blueprintCategory } from '../../constants/starterBlueprints';

export interface StudioPaletteAction {
  id: string;
  label: string;
  hint?: string;
  shortcut?: string;
  onRun: () => void;
}

interface StudioCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  components: ComponentType[];
  actions: StudioPaletteAction[];
  onInsertWidget: (component: ComponentType) => void;
  onInsertBlueprint: (blueprint: SectionBlueprint) => void;
}

type PaletteEntry =
  | { kind: 'action'; id: string; title: string; subtitle?: string; shortcut?: string; badge: string; action: StudioPaletteAction }
  | { kind: 'blueprint'; id: string; title: string; subtitle: string; badge: string; blueprint: SectionBlueprint }
  | { kind: 'widget'; id: string; title: string; subtitle: string; badge: string; component: ComponentType };

export const StudioCommandPalette: React.FC<StudioCommandPaletteProps> = ({
  open,
  onClose,
  components,
  actions,
  onInsertWidget,
  onInsertBlueprint
}) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    for (const bp of SECTION_BLUEPRINTS) {
      const name = blueprintText(t as any, bp, 'name');
      const description = blueprintText(t as any, bp, 'description');
      const category = blueprintCategory(t as any, bp.category);
      // Search matches the shown (translated) and the English source text.
      const hay = `${name} ${description} ${category} ${bp.name} ${bp.description} section template blueprint`.toLowerCase();
      if (!q || hay.includes(q)) {
        list.push({
          kind: 'blueprint',
          id: `bp:${bp.id}`,
          title: name,
          subtitle: description,
          badge: category,
          blueprint: bp
        });
      }
    }

    for (const comp of components) {
      const label = t(`palette.type.${comp.type}`, { defaultValue: comp.label });
      const cat = t(`palette.category.${comp.category.toLowerCase()}`, { defaultValue: comp.category });
      const hay = `${label} ${comp.type} ${cat}`.toLowerCase();
      if (!q || hay.includes(q)) {
        list.push({
          kind: 'widget',
          id: `w:${comp.type}`,
          title: label,
          subtitle: `${cat} · ${comp.type}`,
          badge: t('studio.palette.widgetBadge', { defaultValue: 'Widget' }),
          component: comp
        });
      }
    }

    for (const act of actions) {
      const hay = `${act.label} ${act.hint || ''} action command`.toLowerCase();
      if (!q || hay.includes(q)) {
        list.push({
          kind: 'action',
          id: `a:${act.id}`,
          title: act.label,
          subtitle: act.hint,
          shortcut: act.shortcut,
          badge: t('studio.palette.actionBadge', { defaultValue: 'Action' }),
          action: act
        });
      }
    }

    // Prioritize exact/starts-with matches when user is typing
    if (q) {
      list.sort((a, b) => {
        const aStarts = a.title.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.title.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.title.localeCompare(b.title);
      });
    }

    return list.slice(0, 48);
  }, [query, components, actions, t]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const runEntry = (entry: PaletteEntry) => {
    onClose();
    if (entry.kind === 'widget') {
      onInsertWidget(entry.component);
    } else if (entry.kind === 'blueprint') {
      onInsertBlueprint(entry.blueprint);
    } else {
      entry.action.onRun();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (entries.length ? (prev - 1 + entries.length) % entries.length : 0));
    } else if (event.key === 'Enter' && entries[activeIndex]) {
      event.preventDefault();
      runEntry(entries[activeIndex]);
    }
  };

  return createPortal(
    <div
      ref={dialogRef}
      className="ab-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.quickInsertTitle', { defaultValue: 'Studio Quick Insert & Commands' })}
      onClick={onClose}
    >
      <div className="ab-cmd-modal" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="ab-cmd-input-row">
          <Search size={15} className="ab-cmd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="ab-cmd-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('editor.quickInsertPlaceholder', {
              defaultValue: 'Insert any widget, section blueprint, or run a studio command…'
            })}
          />
          {query && (
            <button type="button" className="ab-tree-act" onClick={() => setQuery('')} aria-label={t('studio.palette.clear', { defaultValue: 'Clear search' })}>
              <X size={13} />
            </button>
          )}
          <kbd className="ab-kbd">Esc</kbd>
        </div>

        <div className="ab-cmd-list" role="listbox">
          {entries.length === 0 ? (
            <div className="ab-cmd-empty">
              {t('editor.quickInsertNoMatch', { defaultValue: 'No matching widgets, blueprints, or commands.' })}
            </div>
          ) : (
            entries.map((entry, idx) => (
              <button
                key={entry.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className="ab-cmd-item"
                data-active={idx === activeIndex || undefined}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => runEntry(entry)}
              >
                <span className="ab-cmd-icon">
                  {entry.kind === 'blueprint' ? (
                    <Sparkles size={14} />
                  ) : entry.kind === 'widget' ? (
                    entry.component.icon || <LayoutGrid size={14} />
                  ) : (
                    <Zap size={14} />
                  )}
                </span>
                <span className="ab-cmd-text">
                  <span className="ab-cmd-title">{entry.title}</span>
                  {entry.subtitle && <span className="ab-cmd-sub">{entry.subtitle}</span>}
                </span>
                <span className="ab-cmd-meta">
                  {entry.kind === 'action' && entry.shortcut ? (
                    <kbd className="ab-kbd">{entry.shortcut}</kbd>
                  ) : (
                    <span className="ab-tree-pill">{entry.badge}</span>
                  )}
                  {idx === activeIndex && <Plus size={13} />}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="ab-cmd-foot">
          <span>
            <kbd className="ab-kbd">↑↓</kbd> {t('editor.cmdNavigate', { defaultValue: 'Navigate' })}
          </span>
          <span>
            <kbd className="ab-kbd"><CornerDownLeft size={10} /></kbd> {t('editor.cmdInsert', { defaultValue: 'Insert / Run' })}
          </span>
          <span>
            <kbd className="ab-kbd">/</kbd> {t('editor.cmdOpen', { defaultValue: 'Quick insert' })}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default StudioCommandPalette;
