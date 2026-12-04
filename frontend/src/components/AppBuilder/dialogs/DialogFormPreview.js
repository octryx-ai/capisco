import React from 'react';
import { useTranslation } from 'react-i18next';
import { fieldColumn } from './dialogFieldModel';

// Preview of the form with its columns; without seeing them, "column 2" is just a number.
const DialogFormPreview = ({ editing }) => {
  const { t } = useTranslation();
  const fields = editing.fields || [];
  return (
    <div className="mt-4">
      <h3 className="admin-directory-sectionbar__title mb-2">
        {t('dialogs.preview', { defaultValue: 'Preview' })}
      </h3>
      <div className="rounded p-4" style={{ border: '1px solid var(--apb-border)', background: 'var(--apb-surface-sunken)' }}>
        <div className="text-sm font-semibold mb-3" style={{ color: 'var(--apb-heading)' }}>
          {editing.title || editing.name || t('dialogLibrary.new', { defaultValue: 'New form' })}
        </div>
        <div className="grid gap-4" style={{
          gridTemplateColumns: `repeat(${Math.max(1, ...fields.map(fieldColumn))}, minmax(0, 1fr))`
        }}>
          {Array.from(new Set(fields.map(fieldColumn)))
            .sort((a, b) => a - b)
            .map((column) => (
              <div key={column}>
                {fields.filter((f) => fieldColumn(f) === column).map((f, k) => (
                  <div key={k} className="mb-2">
                    <div className="text-xs mb-1" style={{ color: 'var(--apb-muted)' }}>
                      {f.label || f.name || '—'}
                      {f.mandatory && <span className="text-red-600"> *</span>}
                    </div>
                    {f.type === 'display' ? (
                      <div className="text-xs font-mono" style={{ color: 'var(--apb-muted)' }}>{f.value || '—'}</div>
                    ) : f.type === 'select' ? (
                      <select disabled className="input input-sm w-full">
                        {(f.options || []).map((o, n) => (
                          <option key={n}>{o.label || o.value}</option>
                        ))}
                      </select>
                    ) : f.type === 'checkbox' ? (
                      <input type="checkbox" disabled
                             defaultChecked={String(f.default) === 'true'}
                             className="w-3.5 h-3.5" />
                    ) : (
                      <input disabled placeholder={f.default || ''}
                             className="input input-sm w-full" />
                    )}
                  </div>
                ))}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export default DialogFormPreview;
