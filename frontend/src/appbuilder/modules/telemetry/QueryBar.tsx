import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { suggest, type Suggestion } from './queryLanguage';

interface Props {
  value: string;
  onSubmit: (query: string) => void;
  fields: string[];
  valuesOf: (field: string) => { value: string; count?: number }[];
  placeholder: string;
}

/**
 * The search line: field:value tokens and free text, suggestions for fields and their values while typing, Enter runs
 * the search. The text stays a draft until it runs, so typing never reloads on every key.
 */
export const QueryBar: React.FC<Props> = ({ value, onSubmit, fields, valuesOf, placeholder }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [caret, setCaret] = useState(value.length);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Enter takes a suggestion only after the arrows picked one; otherwise it runs the search (Tab always takes it)
  const [picked, setPicked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  useEffect(() => { setDraft(value); }, [value]);

  const { replaceFrom, items } = open ? suggest(draft, caret, fields, valuesOf) : { replaceFrom: 0, items: [] as Suggestion[] };
  const shown = items.length > 0;

  const accept = (s: Suggestion) => {
    const rest = draft.slice(caret).replace(/^\S*/, '');
    const next = draft.slice(0, replaceFrom) + s.insert + rest;
    const pos = replaceFrom + s.insert.length;
    setDraft(next);
    setCaret(pos);
    setActive(0);
    setPicked(false);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(pos, pos); });
  };
  const run = () => { setOpen(false); onSubmit(draft.trim()); };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (shown && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
      setPicked(true);
    } else if (shown && (e.key === 'Tab' || (e.key === 'Enter' && picked))) {
      e.preventDefault();
      accept(items[Math.min(active, items.length - 1)]);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run();
    } else if (e.key === 'Escape') {
      if (shown) { e.preventDefault(); setOpen(false); } else if (draft !== value) setDraft(value);
    }
  };

  return (
    <div className="apb-tel-query">
      <Search size={14} className="apb-tel-query-icon" aria-hidden />
      <input ref={input} className="apb-tel-query-input" value={draft} placeholder={placeholder} spellCheck={false}
        role="combobox" aria-expanded={shown} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={shown ? `${listId}-${active}` : undefined}
        aria-label={t('widget.telemetry.query', { defaultValue: 'Search, e.g. service:payment -host:pay-1 "timed out"' })}
        onChange={(e) => { setDraft(e.target.value); setCaret(e.target.selectionStart ?? e.target.value.length); setOpen(true); setActive(0); setPicked(false); }}
        onKeyDown={onKey} onClick={(e) => setCaret((e.target as HTMLInputElement).selectionStart ?? 0)}
        onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 120)} />
      {draft !== value && <span className="apb-tel-query-hint">{t('widget.telemetry.enterToRun', { defaultValue: 'Enter to run' })}</span>}
      <button type="button" className="apb-tel-btn is-primary" onClick={run}>{t('widget.telemetry.run', { defaultValue: 'Search' })}</button>
      {shown && (
        <ul id={listId} role="listbox" className="apb-tel-suggest">
          {items.map((s, i) => (
            <li key={s.insert} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={i === active ? 'is-active' : ''}
              onMouseDown={(e) => { e.preventDefault(); accept(s); }} onMouseEnter={() => setActive(i)}>
              <span>{s.label}</span>{s.detail && <em>{s.detail}</em>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
