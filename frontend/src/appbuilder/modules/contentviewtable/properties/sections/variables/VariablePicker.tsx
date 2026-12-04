import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * A column name: typed freely, or picked from the fields the selected record
 * offers. Picking reports `picked = true`, so the caller can derive the value
 * type from the name the way the old "Select" list did; typing does not.
 */
export const VariablePicker: React.FC<{
  id?: string;
  value: string;
  options: string[];
  onChange: (name: string, picked: boolean) => void;
  'aria-describedby'?: string;
}> = ({ id, value, options, onChange, ...rest }) => {
  const { t } = useTranslation();
  const listId = useId();
  const [open, setOpen] = useState(false);
  // Typing filters the list; opening it with the button shows every field.
  const [filtering, setFiltering] = useState(false);
  const needle = value.trim().toLowerCase();
  const shown = filtering && needle ? options.filter(option => option.toLowerCase().includes(needle)) : options;
  return (
    <div className="apb-cvt-combo">
      <div className="apb-cvt-combo__control">
        <input
          id={id}
          type="text"
          value={value}
          spellCheck={false}
          aria-describedby={rest['aria-describedby']}
          aria-expanded={open}
          aria-controls={listId}
          role="combobox"
          aria-autocomplete="list"
          onChange={event => {
            onChange(event.target.value, false);
            setFiltering(true);
            setOpen(true);
          }}
          onKeyDown={event => {
            if (event.key === 'Escape' && open) {
              event.stopPropagation();
              setOpen(false);
            }
          }}
        />
        <button
          type="button"
          className="apb-props-iconbutton"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={t('props.contentViewTable.chooseVariable', { defaultValue: 'Choose from the record fields' })}
          onClick={() => {
            setFiltering(false);
            setOpen(current => !current);
          }}
        >
          <ChevronDown size={14} />
        </button>
      </div>
      {open && (
        <ul id={listId} role="listbox" className="apb-cvt-combo__list">
          {shown.length === 0 ? (
            <li className="apb-cvt-combo__empty">
              {t('props.contentViewTable.noVariablesMatchYourSearch', { defaultValue: 'No variables match your search' })}
            </li>
          ) : (
            shown.map(option => (
              <li key={option} role="option" aria-selected={option === value}>
                <button
                  type="button"
                  className="apb-cvt-combo__option"
                  onClick={() => {
                    onChange(option, true);
                    setOpen(false);
                  }}
                >
                  {option}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};
