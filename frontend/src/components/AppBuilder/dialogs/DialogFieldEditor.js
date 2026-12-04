import React from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { FIELD_TYPES, optionsToText, parseOptionsText } from './dialogFieldModel';
import { inputCls, labelCls, labelStyle } from './dialogEditorStyles';

// Editor row for one form field: label, name, type, column, type-specific settings and flags.
const DialogFieldEditor = ({ field: f, index: i, onChange, onMove, onRemove }) => {
  const { t } = useTranslation();
  const change = (patch) => onChange(i, patch);
  return (
    <div className="p-3 space-y-2" style={i > 0 ? { borderTop: '1px solid var(--apb-border)' } : undefined}>
      <div className="grid grid-cols-12 gap-2 items-end">
        <div className="col-span-3">
          <label className={labelCls} style={labelStyle}>{t('dialogs.fieldLabel', { defaultValue: 'Label' })}</label>
          <input value={f.label} onChange={(e) => change({ label: e.target.value })} className={inputCls} />
        </div>
        <div className="col-span-3">
          <label className={labelCls} style={labelStyle}>{t('dialogs.fieldName', { defaultValue: 'Name' })}</label>
          <input value={f.name} onChange={(e) => change({ name: e.target.value })}
                 className={`${inputCls} font-mono`} />
        </div>
        <div className="col-span-2">
          <label className={labelCls} style={labelStyle}>{t('dialogs.fieldType', { defaultValue: 'Type' })}</label>
          <select value={f.type} onChange={(e) => change({ type: e.target.value })} className={inputCls}>
            {FIELD_TYPES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className={labelCls} style={labelStyle}>{t('dialogs.fieldColumn', { defaultValue: 'Column' })}</label>
          <input type="number" min={1} max={4} value={f.column}
                 onChange={(e) => change({ column: Number(e.target.value) || 1 })}
                 className={inputCls} />
        </div>
        <div className="col-span-2 flex justify-end gap-1 pb-1">
          <button type="button" onClick={() => onMove(i, -1)} className="cx-btn cx-btn--icon" title="up"><ArrowUp size={13} /></button>
          <button type="button" onClick={() => onMove(i, 1)} className="cx-btn cx-btn--icon" title="down"><ArrowDown size={13} /></button>
          <button type="button" onClick={() => onRemove(i)}
                  className="cx-btn cx-btn--icon cx-btn--danger" title={t('common.delete', { defaultValue: 'Delete' })}>
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Display field: the value comes from the result, not from the user. */}
      {f.type === 'display' && (
        <div>
          <label className={labelCls} style={labelStyle}>{t('dialogs.fieldValue', { defaultValue: 'Value from the result' })}</label>
          <input value={f.value || ''} onChange={(e) => change({ value: e.target.value })}
                 placeholder="${output.someField}"
                 className={`${inputCls} font-mono`} />
        </div>
      )}

      {f.type === 'select' && (
        <div>
          <label className={labelCls} style={labelStyle}>
            {t('dialogs.fieldOptions', { defaultValue: 'Options - one per line, "value = label"' })}
          </label>
          <textarea
            rows={3}
            value={optionsToText(f.options)}
            onChange={(e) => change({ options: parseOptionsText(e.target.value) })}
            className={`${inputCls} font-mono text-xs`} />
        </div>
      )}

      <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--apb-text)' }}>
        {f.type !== 'display' && (
          <>
            <label className="flex items-center">
              <input type="checkbox" className="mr-1" checked={!!f.mandatory}
                     onChange={(e) => change({ mandatory: e.target.checked })} />
              {t('dialogs.mandatory', { defaultValue: 'Mandatory' })}
            </label>
            <div className="flex items-center gap-1">
              <span>{t('dialogs.fieldDefault', { defaultValue: 'Default' })}:</span>
              <input value={f.default || ''} onChange={(e) => change({ default: e.target.value })}
                     className="input input-sm font-mono w-32" />
            </div>
          </>
        )}
        <label className="flex items-center">
          <input type="checkbox" className="mr-1" checked={!!f.copyable}
                 onChange={(e) => change({ copyable: e.target.checked })} />
          {t('dialogs.copyable', { defaultValue: 'Copyable' })}
        </label>
      </div>
    </div>
  );
};

export default DialogFieldEditor;
