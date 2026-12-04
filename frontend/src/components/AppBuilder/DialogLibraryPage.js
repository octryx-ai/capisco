import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { Plus, X as XIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DialogShell, PageHeader } from '../ui';
import '../ui/capisco-tables.css';
import { emptyField, fieldToSave } from './dialogs/dialogFieldModel';
import DialogLibraryTable from './dialogs/DialogLibraryTable';
import DialogDefinitionEditor from './dialogs/DialogDefinitionEditor';

export { fieldToSave };

/**
 * Forms that action buttons use, stored as "dialogs" (API, table and REQUEST/RESPONSE keep that name; the UI says "form").
 * REQUEST asks for values before execution, RESPONSE shows values after it; fields are edited one by one, not as JSON.
 */
const DialogLibraryPage = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(async () => {
    try {
      const resp = await axios.get(`${getBackendUrl()}/api/appbuilder/dialogs`, { headers: getApiHeaders() });
      setEntries(Array.isArray(resp.data) ? resp.data : []);
      setError(null);
    } catch (e) {
      setError(t('dialogLibrary.loadFailed', { defaultValue: 'Loading the forms failed' }));
    }
    setLoading(false);
  }, [getBackendUrl, getApiHeaders, t]);

  useEffect(() => {
    load();
  }, [load]);

  /** Turn the stored JSON into the editable field list. */
  const forEditing = d => {
    let fields = [];
    try {
      fields = d.fieldsJson ? JSON.parse(d.fieldsJson) : [];
    } catch (e) {
      // Do not swallow damaged JSON: otherwise saving would silently
      // overwrite the fields with an empty list.
      setError(
        t('dialogs.brokenFields', {
          defaultValue: 'The stored fields of "{{name}}" are not valid JSON and were not loaded.',
          name: d.name
        })
      );
      fields = [];
    }
    return { ...d, fields: fields.map(f => ({ ...emptyField(f.column), ...f })) };
  };

  /**
   * Loading and saving must agree on the state key `fields`.
   * Otherwise every form would open empty and Save would write that emptiness back.
   */
  const save = async () => {
    if (!editing?.name?.trim()) return;
    const body = {
      name: editing.name.trim(),
      description: editing.description || '',
      title: editing.title || '',
      purpose: editing.purpose || 'REQUEST',
      fieldsJson: JSON.stringify((editing.fields || []).map(fieldToSave))
    };
    try {
      if (editing.id) {
        await axios.put(`${getBackendUrl()}/api/appbuilder/dialogs/${editing.id}`, body, { headers: getApiHeaders() });
      } else {
        await axios.post(`${getBackendUrl()}/api/appbuilder/dialogs`, body, { headers: getApiHeaders() });
      }
      setEditing(null);
      load();
    } catch (e) {
      setError(e.response?.data?.error || t('dialogs.saveFailed', { defaultValue: 'Saving failed' }));
    }
  };

  const deleteDialog = async () => {
    try {
      await axios.delete(`${getBackendUrl()}/api/appbuilder/dialogs/${confirmDelete.id}`, { headers: getApiHeaders() });
      setConfirmDelete(null);
      load();
    } catch (e) {
      setError(t('dialogs.deleteFailed', { defaultValue: 'Deleting failed' }));
    }
  };

  return (
    <div>
      <PageHeader
        title={t('dialogLibrary.title', { defaultValue: 'Forms' })}
        description={t('dialogLibrary.subtitle', {
          defaultValue: 'Forms that action buttons use - an input form asks for values before a workflow runs, a result view shows values after it ran.'
        })}
        count={loading ? undefined : entries.length}
      >
        <button
          type="button"
          onClick={() => setEditing({ name: '', description: '', title: '', purpose: 'REQUEST', fields: [emptyField(1)] })}
          className="cx-btn cx-btn--primary"
        >
          <Plus size={13} /> {t('dialogLibrary.new', { defaultValue: 'New form' })}
        </button>
      </PageHeader>

      {error && (
        <div className="admin-directory-notice admin-directory-notice--error" role="alert">
          <span className="flex-1">{String(error)}</span>
          <button type="button" onClick={() => setError(null)} className="cx-btn cx-btn--icon" aria-label={t('common.close', { defaultValue: 'Close' })}>
            <XIcon size={13} />
          </button>
        </div>
      )}

      <DialogLibraryTable entries={entries} loading={loading} onEdit={d => setEditing(forEditing(d))} onDelete={setConfirmDelete} />

      {editing && <DialogDefinitionEditor editing={editing} setEditing={setEditing} onSave={save} />}

      {confirmDelete && (
        <DialogShell onClose={() => setConfirmDelete(null)} width="28rem" labelledBy="dialoglibrarypage-dialog-title-2" role="alertdialog">
          <div className="p-6">
            <h2 id="dialoglibrarypage-dialog-title-2" className="mb-2" style={{ fontSize: 16, fontWeight: 600, color: 'var(--apb-heading)' }}>
              {t('dialogLibrary.deleteTitle', { defaultValue: 'Delete form' })}
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--apb-text)' }}>
              {t('dialogs.deleteHint', {
                defaultValue: 'Delete "{{name}}"? Buttons still pointing at it will no longer open a window.',
                name: confirmDelete.name
              })}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="cx-btn">
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button type="button" onClick={deleteDialog} className="cx-btn cx-btn--danger">
                {t('common.delete', { defaultValue: 'Delete' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}
    </div>
  );
};

export default DialogLibraryPage;
