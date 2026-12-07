import React from 'react';
import { Pencil } from 'lucide-react';
import { CxBadge, CxIconButton, CxTableCard } from '../ui/CxTable';
import { formatVersionDate } from './versionFormat';

const COLUMNS = [
  { label: 'Version' },
  { label: 'Status', width: '6rem' },
  { label: 'Created', width: '10rem' },
  { label: 'Actions', align: 'right', width: '12rem' }
];

/** The draft (if any) and the published versions, with publish, activate and restore actions. */
const VersionHistoryTable = ({ state: v, translate, onRevert }) => {
  const { versions, draftVersion, selectedVersion, setSelectedVersion, handlePublishDraft, handleSetActiveVersion } = v;
  const published = versions.filter((version) => !version.draft);
  const empty = translate('componentProps.script.version.noVersions', 'No published versions yet');

  return (
    <CxTableCard caption="Version History" columns={COLUMNS} hasRows={Boolean(draftVersion) || published.length > 0} empty={empty}>
      {draftVersion && (
        <tr key={draftVersion.id}>
          <td>
            <span className="cx-table__name">{translate('componentProps.script.version.draftLabel', 'Draft')}</span>
            {draftVersion.comment && <span className="cx-table__desc block">{draftVersion.comment}</span>}
          </td>
          <td><CxBadge tone="warn">Draft</CxBadge></td>
          <td className="whitespace-nowrap tabular-nums">{formatVersionDate(draftVersion.createdAt || new Date())}</td>
          <td className="text-right">
            <div className="cx-table__actions">
              <button type="button" className="cx-btn" onClick={handlePublishDraft}>
                {translate('componentProps.script.version.publish', 'Publish')}
              </button>
              <CxIconButton label={translate('componentProps.script.version.edit', 'Edit')} icon={<Pencil size={14} aria-hidden="true" />}
                onClick={() => onRevert?.(draftVersion)} />
            </div>
          </td>
        </tr>
      )}

      {draftVersion && published.length === 0 && (
        <tr><td colSpan={COLUMNS.length} className="cx-empty">{empty}</td></tr>
      )}
      {published.map(version => (
        <tr key={version.id} className={selectedVersion === version.id ? 'bg-[var(--apb-hover)]' : undefined}>
          <td>
            <span className="cx-table__name">Version {version.versionNumber}</span>
            {version.comment && <span className="cx-table__desc block">{version.comment}</span>}
          </td>
          <td><CxBadge tone={version.active ? 'ok' : 'idle'}>{version.active ? 'Active' : 'Archived'}</CxBadge></td>
          <td className="whitespace-nowrap tabular-nums">{formatVersionDate(version.createdAt || new Date())}</td>
          <td className="text-right">
            <div className="cx-table__actions">
              {!version.active && (
                <button type="button" className="cx-btn" onClick={() => handleSetActiveVersion(version.versionNumber)}>
                  {translate('componentProps.script.version.setActive', 'Set Active')}
                </button>
              )}
              <button type="button" className="cx-btn" onClick={() => {
                setSelectedVersion(version.id);
                onRevert?.(version);
              }}>
                {translate('componentProps.script.version.restore', 'Restore')}
              </button>
            </div>
          </td>
        </tr>
      ))}
    </CxTableCard>
  );
};

export default VersionHistoryTable;
