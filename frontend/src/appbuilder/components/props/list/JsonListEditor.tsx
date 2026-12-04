import React, { useId, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { JsonRow, moveRow, parseJsonList, rawText, serializeJsonList } from './jsonList';
import { ListCell, ListColumn } from './ListCell';
import { displayText } from '../displayText';

export type { ListColumn } from './ListCell';

export interface JsonListEditorProps {
  label: string;
  /** The stored list: JSON text (usual) or an array. */
  value: unknown;
  onChange: (json: string) => void;
  columns: ListColumn[];
  /** A new row; defaults to every column empty. */
  newRow?: () => JsonRow;
  /** Header text of a row (collapsed rows show only this). */
  rowTitle?: (row: JsonRow, index: number) => string;
  maxRows?: number;
  /** Known source fields, offered for columns of type "field". */
  fieldOptions?: string[];
  /** Widget-specific editors for a row (format profile, link ...), below its fields. */
  renderRowExtras?: (row: JsonRow, index: number, update: (next: JsonRow) => void) => React.ReactNode;
  /** Rows start open (short lists) or collapsed (long field lists). */
  rowsOpen?: boolean;
  hint?: React.ReactNode;
  /** Plain values in the list are shown as rows with this key (see parseJsonList). */
  primitiveKey?: string;
  /** Id of the suggestion list, for widget extras that offer the same fields. */
  datalistId?: string;
}

/**
 * Edits a list stored as JSON text as rows (add, remove, reorder), with the raw JSON one click away.
 * Edits keep the stored style and unknown keys; text that is not a valid list shows an alert and is only editable raw.
 */
export const JsonListEditor: React.FC<JsonListEditorProps> = ({
  label,
  value,
  onChange,
  columns,
  newRow,
  rowTitle,
  maxRows = 50,
  fieldOptions = [],
  renderRowExtras,
  rowsOpen = true,
  hint,
  datalistId,
  primitiveKey
}) => {
  const { t } = useTranslation();
  const id = useId();
  const listId = datalistId || `${id}-fields`;
  const [raw, setRaw] = useState(false);
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const { rows, invalid } = parseJsonList(value, primitiveKey);
  const write = (next: JsonRow[]) => onChange(serializeJsonList(next, value));
  const update = (index: number) => (next: JsonRow) => write(rows.map((row, i) => (i === index ? next : row)));
  const empty = () => (newRow ? newRow() : Object.fromEntries(columns.filter(c => c.type !== 'checkbox').map(c => [c.key, ''])));
  const isOpen = (index: number) => toggled[index] ?? rowsOpen;
  const titleOf = (row: JsonRow, index: number) =>
    (rowTitle ? rowTitle(row, index) : displayText(String(row.label || row.title || row.name || row.field || row.value || ''), t as any)) ||
    `${t('workbench.entry', { defaultValue: 'Entry' })} ${index + 1}`;

  return (
    <div className="apb-list-editor" data-prop-field>
      <div className="apb-prop-field__labelrow">
        <span className="apb-prop-field__label" data-prop-label>
          {label}
        </span>
        <span className="apb-prop-field__hint">{invalid ? '' : t('props.panel.listCount', { defaultValue: '{{count}} entries', count: rows.length })}</span>
      </div>
      {hint && <p className="apb-prop-field__hint">{hint}</p>}
      {invalid ? (
        <p role="alert" className="apb-prop-field__error">
          {t('workbench.editorInvalid', { defaultValue: 'Invalid list. Correct it in Advanced JSON; the saved configuration has been preserved.' })}
        </p>
      ) : (
        rows.map((row, index) => {
          const open = isOpen(index),
            bodyId = `${id}-row-${index}`;
          return (
            <div key={index} className="apb-list-row" data-open={open ? 'true' : 'false'}>
              <div className="apb-list-row__head">
                <button
                  type="button"
                  className="apb-list-row__title"
                  aria-expanded={open}
                  aria-controls={bodyId}
                  onClick={() => setToggled(current => ({ ...current, [index]: !open }))}
                >
                  <ChevronRight size={14} aria-hidden="true" className="apb-prop-section__chevron" />
                  <span>{titleOf(row, index)}</span>
                </button>
                <button
                  type="button"
                  className="apb-props-iconbutton"
                  aria-label={t('workbench.moveUp', { defaultValue: 'Move up' })}
                  disabled={index === 0}
                  onClick={() => write(moveRow(rows, index, -1))}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  className="apb-props-iconbutton"
                  aria-label={t('workbench.moveDown', { defaultValue: 'Move down' })}
                  disabled={index === rows.length - 1}
                  onClick={() => write(moveRow(rows, index, 1))}
                >
                  <ArrowDown size={14} />
                </button>
                <button
                  type="button"
                  className="apb-props-iconbutton"
                  aria-label={t('workbench.removeEntry', { defaultValue: 'Remove entry' })}
                  onClick={() => write(rows.filter((_, i) => i !== index))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div id={bodyId} className="apb-list-row__body" hidden={!open}>
                <div className="apb-list-row__fields">
                  {columns
                    .filter(column => !column.hidden?.(row))
                    .map(column => (
                      <ListCell key={column.key} column={column} row={row} datalistId={listId} onChange={update(index)} />
                    ))}
                </div>
                {renderRowExtras?.(row, index, update(index))}
              </div>
            </div>
          );
        })
      )}
      <datalist id={listId}>
        {fieldOptions.map(field => (
          <option key={field} value={field} />
        ))}
      </datalist>
      <div className="apb-list-editor__actions">
        <button
          type="button"
          className="apb-prop-button"
          disabled={invalid || rows.length >= maxRows}
          onClick={() => {
            setToggled(current => ({ ...current, [rows.length]: true }));
            write([...rows, empty()]);
          }}
        >
          <Plus size={14} aria-hidden="true" /> {t('workbench.addEntry', { defaultValue: 'Add entry' })}
        </button>
        <button type="button" className="apb-prop-link" aria-expanded={raw || invalid} onClick={() => setRaw(!raw)}>
          {t('workbench.advancedJSON', { defaultValue: 'Advanced JSON' })}
        </button>
      </div>
      {(raw || invalid) && (
        <div className="apb-list-cell apb-list-cell--wide">
          <label htmlFor={`${id}-raw`} className="apb-prop-field__label">
            {t('workbench.rawConfig', { defaultValue: 'Configuration JSON' })}
          </label>
          <textarea id={`${id}-raw`} className="apb-prop-code" rows={8} value={rawText(value)} onChange={event => onChange(event.target.value)} />
        </div>
      )}
    </div>
  );
};
