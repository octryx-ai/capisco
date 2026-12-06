import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Person } from './workspaceSettingsApi';

interface Props {
  id: string;
  title: string;
  hint: string;
  names: string[];
  editable: boolean;
  onChange: (names: string[]) => void;
  search: (query: string) => Promise<Person[]>;
}

/** One member list (owners or builders): names as chips, removable, and a user search to add one. */
const MemberList: React.FC<Props> = ({ id, title, hint, names, editable, onChange, search }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Person[]>([]);

  useEffect(() => {
    if (!editable || !query.trim()) { setPeople([]); return undefined; }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      search(query.trim()).then(found => { if (!cancelled) setPeople(found); }).catch(() => setPeople([]));
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, editable]);

  const add = () => {
    const name = query.trim();
    if (!name || names.includes(name)) return;
    onChange([...names, name]);
    setQuery('');
  };

  return (
    <div className="wsa-card wss-section" data-testid={`members-${id}`}>
      <div className="wss-section-head"><h2>{title}</h2></div>
      <p className="wss-readonly">{hint}</p>
      <div className="wss-chips">
        {names.length === 0 && <span className="wss-empty">{t('workspaceSettings.members.none', { defaultValue: 'Nobody yet.' })}</span>}
        {names.map(name => (
          <span key={name} className="wss-chip">
            {name}
            {editable && (
              <button type="button" onClick={() => onChange(names.filter(n => n !== name))}
                aria-label={t('workspaceSettings.members.remove', { defaultValue: 'Remove {{name}}', name })}>
                <X size={12} aria-hidden="true" />
              </button>
            )}
          </span>
        ))}
      </div>
      {editable && (
        <div className="wss-add">
          <input
            className="wsa-input"
            list={`wss-people-${id}`}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
            placeholder={t('workspaceSettings.members.search', { defaultValue: 'User name' })}
            aria-label={t('workspaceSettings.members.addTo', { defaultValue: 'Add to {{list}}', list: title })}
          />
          <datalist id={`wss-people-${id}`}>
            {people.map(p => <option key={p.username} value={p.username}>{p.name || p.username}</option>)}
          </datalist>
          <button type="button" className="wsa-btn" disabled={!query.trim()} onClick={add}>
            {t('workspaceSettings.members.add', { defaultValue: 'Add' })}
          </button>
        </div>
      )}
    </div>
  );
};

export default MemberList;
