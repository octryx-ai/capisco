import React, { useEffect, useId, useState } from 'react';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ListCell, ListColumn } from '../list/ListCell';
import { KeyValueEntry, keyProblems, parseKeyValue, rawObjectText, serializeKeyValue } from './keyValue';

export interface KeyValueEditorProps {
  label: string;
  /** The stored object: JSON text (usual) or an object. */
  value: unknown;
  onChange: (json: string) => void;
  /** Heading of the key column, e.g. "State". */
  keyLabel: string;
  keyPlaceholder?: string;
  /** Simple map (key -> text): heading and look of the value column. */
  valueLabel?: string;
  valuePlaceholder?: string;
  /** Suggested values (e.g. status tokens); any other text stays possible. */
  valueSuggestions?: string[];
  /** Known source fields: offered as values ("field") or as keys ("key"). */
  fieldOptions?: string[];
  fieldsFor?: 'value' | 'key';
  /** Object map (key -> { text, color, ... }): one field per setting of an entry. */
  valueColumns?: ListColumn[];
  /** Object map: a plain text value stands for an entry with this key - written back as text while it still is one. */
  shortKey?: string | ((text: string) => string);
  hint?: React.ReactNode;
  /** Offer the raw JSON (off when an enclosing editor offers it for the whole value). */
  allowRaw?: boolean;
}

/**
 * Edits a JSON object stored as text as "key -> value" entries, losslessly, with the raw JSON one click away.
 * Entries with an empty or duplicate key stay a draft until valid, and non-object text is only editable in the raw editor.
 */
export const KeyValueEditor: React.FC<KeyValueEditorProps> = ({
  label,
  value,
  onChange,
  keyLabel,
  keyPlaceholder,
  valueLabel,
  valuePlaceholder,
  valueSuggestions = [],
  fieldOptions = [],
  fieldsFor = 'value',
  valueColumns,
  shortKey,
  hint,
  allowRaw = true
}) => {
  const { t } = useTranslation();
  const id = useId();
  const [raw, setRaw] = useState(false);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [draft, setDraft] = useState<KeyValueEntry[] | null>(null);
  const stored = rawObjectText(value);
  useEffect(() => setDraft(null), [stored]);

  const objectMode = !!valueColumns;
  const shortKeyOf = (text: string) => (typeof shortKey === 'function' ? shortKey(text) : shortKey);
  const parsed = parseKeyValue(value);
  const invalid =
    parsed.invalid ||
    parsed.entries.some(entry => (objectMode ? !(isObject(entry.value) || (typeof entry.value === 'string' && shortKey)) : !isScalar(entry.value)));
  const entries = draft ?? parsed.entries;
  const problems = keyProblems(entries);

  const commit = (next: KeyValueEntry[]) => {
    if (keyProblems(next).some(Boolean)) setDraft(next);
    else {
      setDraft(null);
      onChange(serializeKeyValue(next, value));
    }
  };
  const replace = (index: number, entry: KeyValueEntry) => commit(entries.map((current, i) => (i === index ? entry : current)));
  const add = () => {
    setOpen(current => ({ ...current, [entries.length]: true }));
    commit([...entries, { key: '', value: objectMode ? {} : '' }]);
  };
  const remove = (index: number) => commit(entries.filter((_, i) => i !== index));

  /** Object mode: the entry as a row of settings; a short text becomes { [shortKey]: text }. */
  const rowOf = (entry: KeyValueEntry) =>
    typeof entry.value === 'string' ? { [shortKeyOf(entry.value) || 'value']: entry.value } : (entry.value as Record<string, unknown>);
  const valueFromRow = (entry: KeyValueEntry, row: Record<string, unknown>) => {
    const keys = Object.keys(row);
    const text = keys.length === 1 ? row[keys[0]] : undefined;
    return typeof entry.value === 'string' && typeof text === 'string' && shortKeyOf(text) === keys[0] ? text : row;
  };

  const keyListId = `${id}-keys`,
    valueListId = `${id}-values`;
  const keyInput = (entry: KeyValueEntry, index: number, labelled: boolean) => (
    <input
      id={`${id}-key-${index}`}
      type="text"
      value={entry.key}
      placeholder={keyPlaceholder}
      spellCheck={false}
      list={fieldsFor === 'key' && fieldOptions.length ? keyListId : undefined}
      aria-label={
        labelled
          ? undefined
          : t('props.panel.kvKeyOf', { defaultValue: '{{label}}, entry {{index}}', label: keyLabel, index: index + 1, interpolation: { escapeValue: false } })
      }
      aria-invalid={problems[index] ? true : undefined}
      aria-describedby={problems[index] ? `${id}-problem-${index}` : undefined}
      onChange={event => replace(index, { ...entry, key: event.target.value })}
    />
  );
  const problemLine = (index: number) => {
    const problem = problems[index];
    // An empty key is the normal state of a new entry (a note); a duplicate is a real conflict (an alert).
    return problem ? (
      <p
        id={`${id}-problem-${index}`}
        role={problem === 'duplicate' ? 'alert' : undefined}
        className={problem === 'duplicate' ? 'apb-prop-field__error' : 'apb-prop-field__hint'}
      >
        {problem === 'duplicate'
          ? t('props.panel.kvKeyDuplicate', { defaultValue: 'This key is used twice - change one to save.' })
          : t('props.panel.kvKeyMissing', { defaultValue: 'Enter a key - the entry is saved once it has one.' })}
      </p>
    ) : null;
  };
  const entryName = (entry: KeyValueEntry) => entry.key || t('props.panel.kvNewEntry', { defaultValue: 'New entry' });

  return (
    <div className="apb-list-editor apb-kv-editor" data-prop-field>
      <div className="apb-prop-field__labelrow">
        <span className="apb-prop-field__label" data-prop-label>
          {label}
        </span>
        <span className="apb-prop-field__hint">{invalid ? '' : t('props.panel.listCount', { defaultValue: '{{count}} entries', count: entries.length })}</span>
      </div>
      {hint && <p className="apb-prop-field__hint">{hint}</p>}
      {invalid ? (
        <p role="alert" className="apb-prop-field__error">
          {t('props.panel.kvInvalid', { defaultValue: 'Not a valid JSON object for this setting. Correct it in Advanced JSON; the saved value is kept.' })}
        </p>
      ) : objectMode ? (
        entries.map((entry, index) => {
          const isOpen = open[index] ?? false,
            bodyId = `${id}-entry-${index}`;
          return (
            <div key={index} className="apb-list-row" data-open={isOpen ? 'true' : 'false'}>
              <div className="apb-list-row__head">
                <button
                  type="button"
                  className="apb-list-row__title"
                  aria-expanded={isOpen}
                  aria-controls={bodyId}
                  onClick={() => setOpen(current => ({ ...current, [index]: !isOpen }))}
                >
                  <ChevronRight size={14} aria-hidden="true" className="apb-prop-section__chevron" />
                  <span>{entryName(entry)}</span>
                </button>
                <button
                  type="button"
                  className="apb-props-iconbutton"
                  aria-label={t('props.panel.kvRemove', { defaultValue: 'Remove {{key}}', key: entryName(entry), interpolation: { escapeValue: false } })}
                  onClick={() => remove(index)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div id={bodyId} className="apb-list-row__body" hidden={!isOpen}>
                <div className="apb-list-row__fields">
                  <div className="apb-list-cell apb-list-cell--wide">
                    <label htmlFor={`${id}-key-${index}`} className="apb-prop-field__label">
                      {keyLabel}
                    </label>
                    {keyInput(entry, index, true)}
                    {problemLine(index)}
                  </div>
                  {valueColumns!.map(column => (
                    <ListCell
                      key={column.key}
                      column={column}
                      row={rowOf(entry)}
                      datalistId={valueListId}
                      onChange={row => replace(index, { ...entry, value: valueFromRow(entry, row) })}
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        })
      ) : (
        entries.length > 0 && (
          <div className="apb-kv-table">
            <div className="apb-kv-table__head" aria-hidden="true">
              <span>{keyLabel}</span>
              <span>{valueLabel}</span>
              <span />
            </div>
            {entries.map((entry, index) => (
              <div key={index} className="apb-kv-table__row">
                {keyInput(entry, index, false)}
                <input
                  type="text"
                  value={entry.value === undefined || entry.value === null ? '' : String(entry.value)}
                  placeholder={valuePlaceholder}
                  spellCheck={false}
                  list={(fieldsFor === 'value' && fieldOptions.length) || valueSuggestions.length ? valueListId : undefined}
                  aria-label={t('props.panel.kvValueFor', {
                    defaultValue: '{{label}} for {{key}}',
                    label: valueLabel || '',
                    key: entryName(entry),
                    interpolation: { escapeValue: false }
                  })}
                  onChange={event => replace(index, { ...entry, value: event.target.value })}
                />
                <button
                  type="button"
                  className="apb-props-iconbutton"
                  aria-label={t('props.panel.kvRemove', { defaultValue: 'Remove {{key}}', key: entryName(entry), interpolation: { escapeValue: false } })}
                  onClick={() => remove(index)}
                >
                  <Trash2 size={14} />
                </button>
                {problemLine(index)}
              </div>
            ))}
          </div>
        )
      )}
      <datalist id={keyListId}>
        {(fieldsFor === 'key' ? fieldOptions : []).map(option => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <datalist id={valueListId}>
        {[...valueSuggestions, ...(fieldsFor === 'value' ? fieldOptions : [])].map(option => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <div className="apb-list-editor__actions">
        <button type="button" className="apb-prop-button" disabled={invalid || entries.some(entry => entry.key === '')} onClick={add}>
          <Plus size={14} aria-hidden="true" /> {t('workbench.addEntry', { defaultValue: 'Add entry' })}
        </button>
        {allowRaw && (
          <button type="button" className="apb-prop-link" aria-expanded={raw || invalid} onClick={() => setRaw(!raw)}>
            {t('workbench.advancedJSON', { defaultValue: 'Advanced JSON' })}
          </button>
        )}
      </div>
      {allowRaw && (raw || invalid) && (
        <div className="apb-list-cell apb-list-cell--wide">
          <label htmlFor={`${id}-raw`} className="apb-prop-field__label">
            {t('workbench.rawConfig', { defaultValue: 'Configuration JSON' })}
          </label>
          <textarea id={`${id}-raw`} className="apb-prop-code" rows={6} value={stored} onChange={event => onChange(event.target.value)} />
        </div>
      )}
    </div>
  );
};

const isObject = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value);
const isScalar = (value: unknown) => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
