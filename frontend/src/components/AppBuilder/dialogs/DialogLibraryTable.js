import React from 'react';
import { useTranslation } from 'react-i18next';
import { Edit, Trash2, PanelTop, LogIn, LogOut } from 'lucide-react';
import { storedFieldCount } from './dialogFieldModel';
import { dialogPurposeLabel } from './dialogPurposeLabel';

// Table of all forms with purpose, field count, description, last change and row actions.
const DialogLibraryTable = ({ entries, loading, onEdit, onDelete }) => {
  const { t } = useTranslation();
  return (
    <div className="cx-table-card">
      <div className="overflow-x-auto">
        <table className="cx-table admin-directory-table">
          <colgroup>
            <col style={{ width: '24%' }} />
            <col style={{ width: '128px' }} />
            <col style={{ width: '72px' }} />
            <col />
            <col style={{ width: '150px' }} />
            <col style={{ width: '80px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{t('dialogs.colName', { defaultValue: 'Name' })}</th>
              <th scope="col">{t('dialogs.colPurpose', { defaultValue: 'Purpose' })}</th>
              <th scope="col" style={{ textAlign: 'right' }}>
                {t('dialogs.colFields', { defaultValue: 'Fields' })}
              </th>
              <th scope="col">{t('dialogs.colDescription', { defaultValue: 'Description' })}</th>
              <th scope="col">{t('dialogs.colUpdated', { defaultValue: 'Updated' })}</th>
              <th scope="col">
                <span className="sr-only">{t('adminShell.actions', { defaultValue: 'Actions' })}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr className="admin-directory-empty-row">
                <td colSpan={6}>
                  <div className="admin-directory-empty">
                    <p className="admin-directory-empty__text">{t('common.loading', { defaultValue: 'Loading...' })}</p>
                  </div>
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr className="admin-directory-empty-row">
                <td colSpan={6}>
                  <div className="admin-directory-empty">
                    <p className="admin-directory-empty__title">{t('dialogLibrary.emptyTitle', { defaultValue: 'No forms yet' })}</p>
                    <p className="admin-directory-empty__text">{t('dialogLibrary.emptyText', { defaultValue: 'Create the first one with "New form".' })}</p>
                  </div>
                </td>
              </tr>
            ) : (
              entries.map(d => (
                <tr key={d.id}>
                  <td>
                    <div className="admin-directory-namecell">
                      <span className="admin-directory-icon-tile" aria-hidden="true">
                        <PanelTop size={13} />
                      </span>
                      <button
                        type="button"
                        onClick={() => onEdit(d)}
                        className="cx-table__name text-left"
                        style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
                        title={d.name}
                      >
                        {d.name}
                      </button>
                    </div>
                  </td>
                  <td>
                    <span className={`cx-badge${d.purpose === 'RESPONSE' ? ' admin-directory-badge--info' : ' cx-badge--warn'}`}>
                      {d.purpose === 'RESPONSE' ? <LogOut size={10} aria-hidden="true" /> : <LogIn size={10} aria-hidden="true" />}
                      {dialogPurposeLabel(t, d.purpose)}
                    </span>
                  </td>
                  <td className="admin-directory-num" style={{ textAlign: 'right' }}>
                    {storedFieldCount(d)}
                  </td>
                  <td className="admin-directory-muted" title={d.description || ''}>
                    <span className="admin-directory-truncate">{d.description || '—'}</span>
                  </td>
                  <td className="admin-directory-muted" style={{ fontSize: 12 }}>
                    <span className="admin-directory-truncate admin-directory-num">
                      {d.updatedAt ? new Date(d.updatedAt).toLocaleDateString() : '—'}
                      {d.updatedBy ? ` · ${d.updatedBy}` : ''}
                    </span>
                  </td>
                  <td className="admin-directory-actions-cell">
                    <div className="cx-table__actions">
                      <button type="button" onClick={() => onEdit(d)} className="cx-btn cx-btn--icon" title={t('common.edit', { defaultValue: 'Edit' })}>
                        <Edit size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(d)}
                        className="cx-btn cx-btn--icon cx-btn--danger"
                        title={t('common.delete', { defaultValue: 'Delete' })}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DialogLibraryTable;
