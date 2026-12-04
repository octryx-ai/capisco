import React, { useState } from 'react';
import { ListTree } from 'lucide-react';
import { TYPE_GROUPS, TYPES, readType, writeType } from './columnTypeCatalog';

/**
 * Picking a column's type instead of typing it, with the schema's own domains and enums listed first.
 * The current value is always an option, since a select missing it would silently show and save its first option.
 */
export default function ColumnTypePicker({ value, onChange, ownTypes }) {
  const parts = readType(value);
  const known = TYPES.find(t => t.name === parts.base);
  const own = (ownTypes || []).find(t => t.name === parts.base);
  const [free, setFree] = useState(false);

  if (free) {
    return (
      <div className="flex items-center gap-1">
        <input autoFocus value={value}
          onChange={e => onChange(e.target.value)}
          className="w-full px-2 py-1 text-xs font-mono" />
        <button onClick={() => setFree(false)} title="back to the list"
          className="btn-icon !p-1"><ListTree className="w-3.5 h-3.5" /></button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <select value={parts.base} title={value}
        onChange={e => {
          if (e.target.value === '__other__') { setFree(true); return; }
          onChange(writeType(e.target.value, parts.first, parts.second));
        }}
        className="px-2 py-1 text-xs font-mono min-w-0 flex-1">
        {/* Whatever the column says now, always, so it is never shown or saved as something else. */}
        {!known && !own && (
          <option value={parts.base}>{parts.base} (as adopted)</option>
        )}
        {(ownTypes || []).length > 0 && (
          <optgroup label="Defined in this schema">
            {ownTypes.map(t => (
              <option key={t.name} value={t.name}>{t.name} ({t.kind})</option>
            ))}
          </optgroup>
        )}
        {TYPE_GROUPS.map(g => (
          <optgroup key={g.group} label={g.group}>
            {g.types.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}
          </optgroup>
        ))}
        <option value="__other__">other…</option>
      </select>
      {known?.takes?.map((what, i) => (
        <input key={what} type="number" min={0}
          value={i === 0 ? parts.first : parts.second}
          placeholder={what.slice(0, 3)}
          title={what}
          onChange={e => onChange(writeType(parts.base,
            i === 0 ? e.target.value : parts.first,
            i === 0 ? parts.second : e.target.value))}
          className="px-1 py-1 text-xs w-11 shrink-0 text-center" />
      ))}
    </div>
  );
}
