import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, ChevronDown, Search } from 'lucide-react';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';

/**
 * Searchable multiselect for roles or groups (visibility control), stored as the comma-separated list
 * isVisibleForRoles/isVisibleForGroups expect. With many entries only the first matches are listed; the search narrows them.
 */

type Kind = 'roles' | 'groups';

const cache: Record<Kind, string[] | null> = { roles: null, groups: null };
const inFlight: Record<Kind, Promise<string[]> | null> = { roles: null, groups: null };

const loadOptions = (kind: Kind): Promise<string[]> => {
  if (cache[kind]) return Promise.resolve(cache[kind]!);
  if (inFlight[kind]) return inFlight[kind]!;
  const url = kind === 'roles' ? '/api/roles' : '/api/groups';
  inFlight[kind] = fetch(`${getBackendUrl()}${url}`, { headers: getAuthHeaders(), credentials: 'include' })
    .then(r => (r.ok ? r.json() : []))
    .then((list: any[]) => {
      const names = (Array.isArray(list) ? list : [])
        .map(e => (kind === 'roles' ? e.roleName : e.name))
        .filter(Boolean)
        .sort((a: string, b: string) => a.localeCompare(b));
      cache[kind] = names;
      inFlight[kind] = null;
      return names;
    })
    .catch(() => {
      inFlight[kind] = null;
      return [];
    });
  return inFlight[kind]!;
};

const MAX_VISIBLE = 12;

interface Props {
  kind: Kind;
  /** Comma-separated list (the storage format) */
  value: string;
  onChange: (next: string) => void;
  label: string;
  helpText?: string;
}

export const RoleGroupMultiSelect: React.FC<Props> = ({ kind, value, onChange, label, helpText }) => {
  const { t } = useTranslation();
  const [options, setOptions] = useState<string[]>(cache[kind] || []);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const labelId = useId();

  const selected = useMemo(
    () => (value || '').split(',').map(s => s.trim()).filter(Boolean),
    [value]
  );

  useEffect(() => {
    if (open && !cache[kind]) {
      loadOptions(kind).then(setOptions);
    } else if (open && cache[kind]) {
      setOptions(cache[kind]!);
    }
  }, [open, kind]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', onDocClick);
      return () => document.removeEventListener('mousedown', onDocClick);
    }
  }, [open]);

  const lower = search.toLowerCase();
  const matches = options.filter(o => !selected.includes(o) && (!lower || o.toLowerCase().includes(lower)));
  const shown = matches.slice(0, MAX_VISIBLE);
  const hidden = matches.length - shown.length;

  const add = (name: string) => {
    onChange([...selected, name].join(','));
    setSearch('');
  };
  const remove = (name: string) => {
    onChange(selected.filter(s => s !== name).join(','));
  };

  const toggle = () => setOpen(o => !o);
  return (
    <div ref={wrapRef} className="apb-prop-field apb-rolepick" data-prop-field>
      <span id={labelId} className="apb-prop-field__label" data-prop-label>{label}</span>
      <div role="button" tabIndex={0} aria-haspopup="listbox" aria-expanded={open} aria-labelledby={labelId}
        aria-describedby={helpText ? `${labelId}-hint` : undefined} className="apb-rolepick__control"
        onClick={toggle} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
        {selected.length === 0 && <span className="apb-rolepick__placeholder">{t('visibility.allUsers', { defaultValue: 'All users (no restriction)' })}</span>}
        {selected.map(name => (
          <span key={name} className="apb-rolepick__chip">
            {name}
            <button type="button" aria-label={t('visibility.removeEntry', { defaultValue: 'Remove {{name}}', name })}
              onClick={(e) => { e.stopPropagation(); remove(name); }}>
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        <ChevronDown size={14} aria-hidden="true" className="apb-rolepick__chevron" />
      </div>

      {open && (
        <div className="apb-rolepick__menu">
          <div className="apb-rolepick__search">
            <Search size={13} aria-hidden="true" />
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)}
              aria-label={t('visibility.search', { defaultValue: 'Search...' })}
              placeholder={t('visibility.search', { defaultValue: 'Search...' })} />
          </div>
          <div className="apb-rolepick__options" role="listbox" aria-labelledby={labelId}>
            {shown.length === 0 && <p className="apb-rolepick__note">{t('visibility.noMatches', { defaultValue: 'No matches' })}</p>}
            {shown.map(name => (
              <button key={name} type="button" role="option" aria-selected={false} className="apb-rolepick__option" onClick={() => add(name)}>{name}</button>
            ))}
            {hidden > 0 && <p className="apb-rolepick__note apb-rolepick__note--more">
              {t('visibility.moreMatches', { defaultValue: '{{count}} more – refine the search', count: hidden })}
            </p>}
          </div>
        </div>
      )}

      {helpText && <p id={`${labelId}-hint`} className="apb-prop-field__hint">{helpText}</p>}
    </div>
  );
};
