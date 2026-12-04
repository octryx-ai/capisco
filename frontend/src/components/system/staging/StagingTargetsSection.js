import React from 'react';
import { Check, FolderGit2, GitBranch, Pencil, RefreshCw, Trash2, Upload } from 'lucide-react';
import { CxEmpty, SettingsSection, Switch } from '../../ui/SettingsSection';

const MirrorSwitch = ({ t, mirrorMode, onMirrorChange }) => (
  <div className="cx-savebar" style={{ justifyContent: 'flex-start', alignItems: 'flex-start', gap: '10px' }}>
    <Switch
      id="mirrorMode"
      checked={mirrorMode}
      label={t('staging.mirror', { defaultValue: 'Mirror - take exactly the state in the repository' })}
      onChange={onMirrorChange}
    />
    <label htmlFor="mirrorMode" style={{ cursor: 'pointer' }}>
      <span className="cx-form-row__label">{t('staging.mirror', { defaultValue: 'Mirror - take exactly the state in the repository' })}</span>
      <span className="cx-form-row__help">
        {t('staging.mirrorHint', {
          defaultValue:
            'Objects deleted on the source are removed here too, and page layouts and workflows are published instead of arriving as drafts. Datasources and users are never touched. Switch off to only add and update.'
        })}
      </span>
    </label>
  </div>
);

const TargetRow = ({ t, target: z, loading, onPush, onCompare, onEdit, onDelete }) => (
  <tr>
    <td>
      <span className="flex items-center gap-2 cx-table__name">
        <FolderGit2 size={13} className="cx-muted flex-shrink-0" aria-hidden="true" />
        <span className="truncate">{z.name}</span>
      </span>
      {z.description && (
        <div className="cx-table__desc" title={z.description}>
          {z.description}
        </div>
      )}
    </td>
    <td>
      <span className="flex items-center gap-2 min-w-0">
        <span className="cx-mono truncate" style={{ fontSize: '11px', color: 'var(--apb-text)' }} title={z.location}>
          {z.location}
        </span>
        {z.secretSet && (
          <span className="cx-badge cx-badge--ok cx-badge--sm flex-shrink-0">
            <Check size={10} aria-hidden="true" />
            {t('staging.tokenSet', { defaultValue: 'token' })}
          </span>
        )}
      </span>
    </td>
    <td>
      <span className="inline-flex items-center gap-1 cx-mono" style={{ fontSize: '11px' }}>
        <GitBranch size={12} className="cx-muted" aria-hidden="true" />
        {z.branch}
      </span>
    </td>
    <td className="tabular-nums cx-muted" style={{ fontSize: '12px' }}>
      {z.lastSyncAt ? String(z.lastSyncAt).replace('T', ' ').slice(0, 16) : '—'}
      {z.lastCommit && (
        <div className="cx-mono" style={{ fontSize: '11px' }}>
          {String(z.lastCommit).slice(0, 8)}
        </div>
      )}
    </td>
    <td style={{ textAlign: 'right' }}>
      <span className="cx-table__actions">
        <button type="button" onClick={() => onPush(z)} disabled={loading} className="cx-btn" title={t('staging.push', { defaultValue: 'Push' })}>
          <Upload size={13} />
          {t('staging.push', { defaultValue: 'Push' })}
        </button>
        <button type="button" onClick={() => onCompare(z)} disabled={loading} className="cx-btn">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          {t('staging.compare', { defaultValue: 'Compare' })}
        </button>
        <button
          type="button"
          onClick={() => onEdit(z)}
          className="cx-btn cx-btn--icon"
          title={t('common.edit', { defaultValue: 'Edit' })}
          aria-label={t('common.edit', { defaultValue: 'Edit' })}
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          onClick={() => onDelete(z)}
          className="cx-btn cx-btn--icon cx-btn--danger"
          title={t('common.delete', { defaultValue: 'Delete' })}
          aria-label={t('common.delete', { defaultValue: 'Delete' })}
        >
          <Trash2 size={13} />
        </button>
      </span>
    </td>
  </tr>
);

/** The repositories this environment pushes to and imports from, with the mirror switch for imports. */
const StagingTargetsSection = ({ t, targets, loading, mirrorMode, onMirrorChange, onPush, onCompare, onEdit, onDelete }) => (
  <SettingsSection
    title={t('staging.targets', { defaultValue: 'Targets' })}
    help={t('staging.targetsHelp', { defaultValue: 'Repositories this environment pushes to and imports from. Compare first, then import.' })}
    body="flush"
    footer={<MirrorSwitch t={t} mirrorMode={mirrorMode} onMirrorChange={onMirrorChange} />}
  >
    <div className="overflow-x-auto">
      <table className="cx-table">
        <colgroup>
          <col style={{ width: '26%' }} />
          <col />
          <col style={{ width: '130px' }} />
          <col style={{ width: '140px' }} />
          <col style={{ width: '220px' }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{t('staging.target', { defaultValue: 'Target' })}</th>
            <th scope="col">{t('staging.location', { defaultValue: 'Location' })}</th>
            <th scope="col">{t('staging.branch', { defaultValue: 'Branch' })}</th>
            <th scope="col">{t('staging.lastSync', { defaultValue: 'Last sync' })}</th>
            <th scope="col" style={{ textAlign: 'right' }}>
              {t('common.actions', { defaultValue: 'Actions' })}
            </th>
          </tr>
        </thead>
        <tbody>
          {targets.map(z => (
            <TargetRow key={z.id} t={t} target={z} loading={loading} onPush={onPush} onCompare={onCompare} onEdit={onEdit} onDelete={onDelete} />
          ))}
          {targets.length === 0 && (
            <tr>
              <td colSpan={5}>
                <CxEmpty title={t('staging.noTargets', { defaultValue: 'No targets configured yet' })}>
                  {t('staging.noTargetsHint', { defaultValue: 'Add a folder or a remote repository, or move configuration with Export / Import ZIP.' })}
                </CxEmpty>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </SettingsSection>
);

export default StagingTargetsSection;
