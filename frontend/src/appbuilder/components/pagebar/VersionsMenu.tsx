import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, History } from 'lucide-react';
import type { Revision } from '../../types';

interface Props {
  revisions: Revision[];
  currentId?: string | null;
  onRestore: (revision: Revision) => void;
}

const isPublished = (id: string) => Number(String(id).split('.')[0]) > 0;

/**
 * The page's history, kept within reach but out of the way: one button "Versions", the list folds out below it.
 * Picking an entry restores it as a new draft (the builder asks first; nothing is lost).
 */
export const VersionsMenu: React.FC<Props> = ({ revisions, currentId, onRestore }) => {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        box.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const when = (ts: string) => {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleString(i18n?.resolvedLanguage || i18n?.language || 'en', { dateStyle: 'short', timeStyle: 'short' });
  };
  return (
    <div className="apb-pagebar-versions" ref={box}>
      <button
        type="button"
        className="apb-pagebar-btn"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(v => !v)}
        title={t('pageBar.versions.title', { defaultValue: 'Earlier versions of this page' })}
      >
        <History size={16} aria-hidden="true" />
        <span className="apb-btn-label apb-btn-label--secondary">{t('pageBar.versions.button', { defaultValue: 'Versions' })}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="apb-pagebar-versions__list" role="list">
          <p className="apb-pagebar-versions__hint">
            {t('pageBar.versions.hint', { defaultValue: 'Pick a version to restore it as a new draft. Nothing is lost.' })}
          </p>
          {revisions.map(r => (
            <button
              key={r.id}
              type="button"
              role="listitem"
              className="apb-pagebar-versions__item"
              aria-current={r.id === currentId ? 'true' : undefined}
              onClick={() => {
                setOpen(false);
                onRestore(r);
              }}
            >
              <span className="apb-pagebar-versions__id">
                <strong>{r.id}</strong>
                <span className={`apb-pagebar-tag apb-pagebar-tag--${isPublished(r.id) ? 'published' : 'draft'}`}>
                  {isPublished(r.id) ? t('pageBar.versions.published', { defaultValue: 'published' }) : t('pageBar.versions.draft', { defaultValue: 'draft' })}
                </span>
                {r.id === currentId && <span className="apb-pagebar-versions__open">{t('pageBar.versions.open', { defaultValue: 'open now' })}</span>}
              </span>
              <span className="apb-pagebar-versions__meta">
                {when(r.timestamp)} · {r.author}
              </span>
              {r.comment && r.comment !== 'No description' && <span className="apb-pagebar-versions__comment">{r.comment}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
