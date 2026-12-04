import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppWindow, FileText, ListTree, X } from 'lucide-react';
import { type Assignment, type TargetType } from '../../../help/api';
import { assignmentKey, describeAssignment, searchTargets, type TargetOption } from './helpTargets';

const TYPE_ICON: Record<TargetType, typeof AppWindow> = { APPLICATION: AppWindow, PAGE: FileText, MENU_ITEM: ListTree };

/** The places a help page is assigned to (applications, pages, menu items), with a search to add more. */
export function Assignments({
  value,
  options,
  onChange,
  error
}: {
  value: Assignment[];
  options: TargetOption[];
  onChange: (v: Assignment[]) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputId = useId();
  const taken = new Set(value.map(assignmentKey));
  const results = searchTargets(options, query, taken);
  const add = (o: TargetOption) => {
    onChange([...value, { targetType: o.targetType, targetId: o.targetId }]);
    setQuery('');
    setActive(0);
  };
  const typeLabel = (type: TargetType) =>
    type === 'APPLICATION'
      ? t('helpAdmin.target.APPLICATION', { defaultValue: 'App' })
      : type === 'PAGE'
        ? t('helpAdmin.target.PAGE', { defaultValue: 'Page' })
        : t('helpAdmin.target.MENU_ITEM', { defaultValue: 'Menu entry' });

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text)' }}>
        {t('helpAdmin.assignedTo', { defaultValue: 'Assigned to' })}
      </label>
      {value.length > 0 && (
        <ul className="flex flex-col gap-1">
          {value.map(a => {
            const o = describeAssignment(a, options);
            const Icon = TYPE_ICON[a.targetType] || FileText;
            return (
              <li key={o.key} className="flex items-center gap-2 text-sm" style={{ minHeight: '28px' }}>
                <Icon size={14} aria-hidden="true" style={{ color: 'var(--apb-muted)', flexShrink: 0 }} />
                <span className="flex-1 min-w-0 truncate" title={`${typeLabel(a.targetType)}: ${o.label}`}>
                  {o.label}
                  {o.context && (
                    <span style={{ color: 'var(--apb-muted)', fontSize: '12px' }}>
                      {' · '}
                      {o.context}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  className="btn-icon"
                  aria-label={t('helpAdmin.unassign', { defaultValue: 'Remove {{name}}', name: o.label })}
                  onClick={() => onChange(value.filter(x => assignmentKey(x) !== o.key))}
                >
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="relative">
        <input
          id={inputId}
          className="input w-full"
          value={query}
          autoComplete="off"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          placeholder={t('helpAdmin.assignSearch', { defaultValue: 'Search app, page or menu entry' })}
          onChange={e => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive(i => Math.min(i + 1, results.length - 1));
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive(i => Math.max(i - 1, 0));
            }
            if (e.key === 'Enter' && results[active]) {
              e.preventDefault();
              add(results[active]);
            }
            if (e.key === 'Escape') setQuery('');
          }}
        />
        {results.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute left-0 right-0 z-20 py-1 border border-gray-200 dark:border-gray-700 rounded-md overflow-hidden"
            style={{ top: 'calc(100% + 4px)', background: 'var(--apb-surface)', boxShadow: 'var(--apb-shadow-float)' }}
          >
            {results.map((o, i) => {
              const Icon = TYPE_ICON[o.targetType];
              return (
                <li
                  key={o.key}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={e => {
                    e.preventDefault();
                    add(o);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer ${i === active ? 'bg-gray-100 dark:bg-gray-700' : ''}`}
                >
                  <Icon size={14} aria-hidden="true" style={{ color: 'var(--apb-muted)', flexShrink: 0 }} />
                  <span className="flex-1 min-w-0 truncate">
                    {o.label}
                    {o.context && (
                      <span style={{ color: 'var(--apb-muted)', fontSize: '12px' }}>
                        {' · '}
                        {o.context}
                      </span>
                    )}
                  </span>
                  <span style={{ fontSize: '11px', color: 'var(--apb-muted)' }}>{typeLabel(o.targetType)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300" style={{ fontSize: '11px' }}>
          {error}
        </p>
      )}
    </div>
  );
}
