import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { DialogShell } from '../../ui';
import { emptyField } from './dialogFieldModel';
import { inputCls, labelCls, labelStyle } from './dialogEditorStyles';
import { dialogPurposeLabel } from './dialogPurposeLabel';
import DialogFieldEditor from './DialogFieldEditor';
import DialogFormPreview from './DialogFormPreview';

// Edit window of one form: name, title, purpose, description, the field list and a live preview.
const DialogDefinitionEditor = ({ editing, setEditing, onSave }) => {
  const { t } = useTranslation();

  const changeField = (i, patch) => setEditing((v) => ({
    ...v, fields: v.fields.map((f, k) => (k === i ? { ...f, ...patch } : f))
  }));
  const moveField = (i, direction) => setEditing((v) => {
    const fresh = [...v.fields];
    const target = i + direction;
    if (target < 0 || target >= fresh.length) return v;
    [fresh[i], fresh[target]] = [fresh[target], fresh[i]];
    return { ...v, fields: fresh };
  });
  const removeField = (i) => setEditing((v) => ({ ...v, fields: v.fields.filter((_, k) => k !== i) }));

  return (
    <DialogShell onClose={() => setEditing(null)} width="56rem" labelledBy="dialoglibrarypage-dialog-title">
      <div className="p-6">
        <h2 id="dialoglibrarypage-dialog-title" className="mb-4" style={{ fontSize: 16, fontWeight: 600, color: 'var(--apb-heading)' }}>
          {editing.id
            ? t('dialogLibrary.editTitle', { defaultValue: 'Edit form: {{name}}', name: editing.name })
            : t('dialogLibrary.new', { defaultValue: 'New form' })}
        </h2>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className={labelCls} style={labelStyle}>{t('dialogs.colName', { defaultValue: 'Name' })} *</label>
            <input autoFocus value={editing.name}
                   onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                   className={inputCls} />
          </div>
          <div>
            <label className={labelCls} style={labelStyle}>{t('dialogs.windowTitle', { defaultValue: 'Window title' })}</label>
            <input value={editing.title || ''}
                   onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                   className={inputCls} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div>
            <label className={labelCls} style={labelStyle}>{t('dialogs.colPurpose', { defaultValue: 'Purpose' })}</label>
            <select value={editing.purpose || 'REQUEST'}
                    onChange={(e) => setEditing({ ...editing, purpose: e.target.value })}
                    className={inputCls}>
              <option value="REQUEST">{dialogPurposeLabel(t, 'REQUEST')}</option>
              <option value="RESPONSE">{dialogPurposeLabel(t, 'RESPONSE')}</option>
            </select>
          </div>
          <div>
            <label className={labelCls} style={labelStyle}>{t('dialogs.colDescription', { defaultValue: 'Description' })}</label>
            <input value={editing.description || ''}
                   onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                   className={inputCls} />
          </div>
        </div>

        <div className="flex items-center justify-between mb-2">
          <h3 className="admin-directory-sectionbar__title">
            {t('dialogs.fields', { defaultValue: 'Fields' })}
          </h3>
          {/* Derive the change from the PREVIOUS state, so quick repeated clicks each add a field. */}
          <button type="button" onClick={() => setEditing((v) => ({ ...v, fields: [...(v.fields || []), emptyField(1)] }))}
                  className="cx-btn">
            <Plus size={13} /> {t('dialogs.addField', { defaultValue: 'Add field' })}
          </button>
        </div>

        <div className="cx-table-card">
          {(editing.fields || []).length === 0 && (
            <div className="p-3 text-xs" style={{ color: 'var(--apb-muted)' }}>
              {t('dialogs.noFields', { defaultValue: 'No fields yet.' })}
            </div>
          )}
          {(editing.fields || []).map((f, i) => (
            <DialogFieldEditor key={i} field={f} index={i} onChange={changeField} onMove={moveField} onRemove={removeField} />
          ))}
        </div>

        <DialogFormPreview editing={editing} />

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => setEditing(null)} className="cx-btn">
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="button" onClick={onSave} disabled={!editing.name?.trim()} className="cx-btn cx-btn--primary">
            {t('common.save', { defaultValue: 'Save' })}
          </button>
        </div>
      </div>
    </DialogShell>
  );
};

export default DialogDefinitionEditor;
