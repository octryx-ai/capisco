import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Edit, Trash2, Save, Shield, Stethoscope, History, TextCursorInput, Upload } from 'lucide-react';
import { formatVersion } from './pageVersionNumbers';

// One page row of an application group: name (or the rename fields), status, application and actions.
const PageRow = ({ page: p, applications, rename, onAssign, onPublish, onCheck, onVersions, onPermissions, onDelete }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isRenaming = rename.renamingId === p.id;

  return (
    <tr>
      <td>
        {isRenaming ? (
          <div className="abp-rename">
            <input
              value={rename.renameValue}
              onChange={e => rename.setRenameValue(e.target.value)}
              className="abp-input"
              aria-label={t('builder.rename', { defaultValue: 'Rename' })}
              autoFocus
            />
            {/* Two pages may share a name; the address may not. */}
            <input
              value={rename.renameSlug}
              onChange={e => rename.setRenameSlug(e.target.value)}
              className="abp-input"
              placeholder={t('builder.slugPlaceholder', { defaultValue: 'Address name (optional)' })}
              title={t('builder.slugHint', {
                defaultValue: 'Used in the page address. Leave empty to derive it from the name. Required when two pages share a name.'
              })}
            />
            <input
              value={rename.renameStages}
              onChange={e => rename.setRenameStages(e.target.value)}
              className="abp-input"
              placeholder={t('builder.stagesPlaceholder', { defaultValue: 'Stages (e.g. non-prod)' })}
              title={t('builder.stagesHint', {
                defaultValue: 'Only on these installations (comma-separated); elsewhere the page does not exist. Empty = everywhere.'
              })}
            />
          </div>
        ) : (
          <div className="abp-name">
            <button type="button" className="cx-table__name abp-name__link" onClick={() => navigate(`/appbuilder/${p.id}/edit`)}>
              {p.name}
            </button>
            {p.slug && <span className="abp-meta">/{p.slug}</span>}
            <span className="abp-meta">#{p.id}</span>
            {p.stages && (
              <span className="cx-badge cx-badge--warn cx-badge--sm" title={t('builder.stagesBadge', { defaultValue: 'Exists only on these installations' })}>
                {p.stages}
              </span>
            )}
          </div>
        )}
      </td>
      <td
        title={
          p.publishedBy
            ? t('builder.byOn', {
                defaultValue: 'by {{author}} on {{date}}',
                author: p.publishedBy,
                date: p.publishedAt ? new Date(p.publishedAt).toLocaleString() : ''
              })
            : undefined
        }
      >
        <div className="abp-status">
          {p.activeVersion ? (
            <span className="cx-badge cx-badge--ok wf-badge--version">v{formatVersion(p.activeVersion)}</span>
          ) : (
            <span className="cx-badge wf-badge--version">v0.0</span>
          )}
          {p.draftVersion && (
            <span className="cx-badge cx-badge--warn">
              {t('builder.draftBadge', { defaultValue: 'Draft' })} v{formatVersion(p.draftVersion)}
            </span>
          )}
        </div>
      </td>
      <td>
        {!isRenaming && (
          <select
            value={p.applicationId ?? ''}
            onChange={e => onAssign(p.id, e.target.value ? Number(e.target.value) : null)}
            title={t('builder.assignApp', { defaultValue: 'Assign to application' })}
            aria-label={t('builder.assignApp', { defaultValue: 'Assign to application' })}
            className="admin-directory-select abp-app-select"
          >
            <option value="">{t('builder.noApplication', { defaultValue: 'No application' })}</option>
            {applications.map(a => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>
        {isRenaming ? (
          <div className="cx-table__actions abp-actions">
            <button type="button" onClick={rename.cancelRename} className="cx-btn">
              {t('common.cancel', { defaultValue: 'Cancel' })}
            </button>
            <button type="button" onClick={() => rename.saveRename(p.id)} className="cx-btn cx-btn--primary">
              <Save size={13} /> {t('common.save', { defaultValue: 'Save' })}
            </button>
          </div>
        ) : (
          <div className="cx-table__actions abp-actions">
            {p.draftVersion && (
              <button
                type="button"
                onClick={() => onPublish(p.id)}
                className="cx-btn abp-publish"
                title={t('builder.publishDraftTitle', { defaultValue: 'Publish draft v{{version}}', version: p.draftVersion })}
              >
                <Upload size={13} /> {t('builder.publish', { defaultValue: 'Publish' })}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(`/appbuilder/${p.id}/edit`)}
              className="cx-btn cx-btn--icon"
              title={t('common.edit', { defaultValue: 'Edit' })}
              aria-label={t('common.edit', { defaultValue: 'Edit' })}
            >
              <Edit size={14} />
            </button>
            {/* "Check page" runs every query of the page once with LIMIT 1. It mostly finds defects in pages no menu reaches, which nobody ever opens. */}
            <button
              type="button"
              onClick={() => onCheck(p)}
              className="cx-btn cx-btn--icon"
              title={t('pageCheck.buttonTitle', { defaultValue: 'Run every query stored in this page and report which ones still work' })}
              aria-label={t('pageCheck.buttonTitle', { defaultValue: 'Run every query stored in this page and report which ones still work' })}
            >
              <Stethoscope size={14} />
            </button>
            <button
              type="button"
              onClick={() => onVersions(p)}
              className="cx-btn cx-btn--icon"
              title={t('builder.versions', { defaultValue: 'Versions' })}
              aria-label={t('builder.versions', { defaultValue: 'Versions' })}
            >
              <History size={14} />
            </button>
            <button
              type="button"
              onClick={() => rename.startRename(p)}
              className="cx-btn cx-btn--icon"
              title={t('builder.rename', { defaultValue: 'Rename' })}
              aria-label={t('builder.rename', { defaultValue: 'Rename' })}
            >
              <TextCursorInput size={14} />
            </button>
            <button
              type="button"
              onClick={() => onPermissions(p)}
              className="cx-btn cx-btn--icon"
              title={t('builder.permissionsTitle', { defaultValue: 'Permissions (roles/groups, owner)' })}
              aria-label={t('builder.permissionsTitle', { defaultValue: 'Permissions (roles/groups, owner)' })}
            >
              <Shield size={14} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(p)}
              className="cx-btn cx-btn--icon cx-btn--danger"
              title={t('common.delete', { defaultValue: 'Delete' })}
              aria-label={t('common.delete', { defaultValue: 'Delete' })}
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </td>
    </tr>
  );
};

export default PageRow;
