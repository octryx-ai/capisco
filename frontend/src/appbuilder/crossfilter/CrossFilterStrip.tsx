import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ListFilter, X } from 'lucide-react';
import { useAppBuilderStore } from '../store';
import { resolveI18n } from '../utils/textResolve';
import { fieldLabel, sourceTitle, valueText } from './labels';
import { setCrossFilters, useCrossFilters } from './state';
import type { CrossFilter } from './model';
import './crossFilter.css';
import { dateLocale } from '../../utils/intlLocale';

/**
 * The visible state of the page cross-filters under the header: one token per filter grouped by source tile, plus
 * "remove all"; nothing while no filter is set. Every token is a button (Enter/Space/Delete/Backspace removes it and
 * moves focus on); Escape on the strip removes all.
 */
export const CrossFilterStrip: React.FC = () => {
  const { t, i18n } = useTranslation();
  const on = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const queryStates = useAppBuilderStore(s => s.queryStates);
  const containers = useAppBuilderStore(s => s.containers);
  const filters = useCrossFilters();
  const ref = useRef<HTMLDivElement>(null);
  if (!on || !filters.length) return null;

  const locale = dateLocale(i18n?.language);
  const resolve = (s: string) => resolveI18n(s, t) || s;
  const remove = (f: CrossFilter, index: number) => {
    setCrossFilters(filters.filter(x => x !== f));
    // keep the keyboard where it was: the next token, else "remove all", else nothing (the strip goes away)
    requestAnimationFrame(() => {
      const buttons = ref.current?.querySelectorAll<HTMLButtonElement>('button[data-cf-token], button[data-cf-all]');
      if (buttons && buttons.length) buttons[Math.min(index, buttons.length - 1)].focus();
    });
  };
  const clear = () => setCrossFilters([]);

  // grouped by source tile, in the order they were set
  const groups: Array<{ source: string; items: Array<{ f: CrossFilter; index: number }> }> = [];
  filters.forEach((f, index) => {
    const source = sourceTitle(f, containers, resolve);
    const g = groups.find(x => x.source === source);
    if (g) g.items.push({ f, index });
    else groups.push({ source, items: [{ f, index }] });
  });

  return (
    <div
      ref={ref}
      className="apb-cf-strip"
      role="region"
      aria-label={t('crossFilter.strip.region', { defaultValue: 'Cross-filters of this page' })}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.preventDefault();
          clear();
        }
      }}
    >
      <span className="apb-cf-strip__lead">
        <ListFilter size={14} aria-hidden />
        {t('crossFilter.strip.title', { defaultValue: 'Filtered by' })}
      </span>
      <ul className="apb-cf-strip__groups">
        {groups.map(g => (
          <li key={g.source || '-'} className="apb-cf-group">
            {g.source && (
              <span className="apb-cf-group__src" title={t('crossFilter.strip.from', { defaultValue: 'from {{source}}', source: g.source })}>
                {g.source}
              </span>
            )}
            {g.items.map(({ f, index }) => {
              const field = fieldLabel(f.field, queryStates);
              const value = valueText(f, locale);
              const label = t('crossFilter.strip.remove', { defaultValue: 'Remove filter {{field}} = {{value}}', field, value });
              return (
                <button
                  key={f.field}
                  type="button"
                  className="apb-cf-token"
                  data-cf-token
                  aria-label={label}
                  title={label}
                  onClick={() => remove(f, index)}
                  onKeyDown={e => {
                    if (e.key === 'Delete' || e.key === 'Backspace') {
                      e.preventDefault();
                      remove(f, index);
                    }
                  }}
                >
                  <span className="apb-cf-token__field">{field}</span>
                  <span className="apb-cf-token__value">{value}</span>
                  <X size={12} aria-hidden className="apb-cf-token__x" />
                </button>
              );
            })}
          </li>
        ))}
      </ul>
      {filters.length > 1 && (
        <button type="button" className="apb-cf-strip__all" data-cf-all onClick={clear}>
          {t('crossFilter.strip.clearAll', { defaultValue: 'remove all' })}
        </button>
      )}
      <span className="apb-cf-strip__hint">{t('crossFilter.strip.drillHint', { defaultValue: 'Alt + click on a value: the rows behind it' })}</span>
      <span className="apb-cf-sr" aria-live="polite">
        {t('crossFilter.strip.count', { defaultValue: '{{n}} cross-filters active', n: filters.length })}
      </span>
    </div>
  );
};

export default CrossFilterStrip;
