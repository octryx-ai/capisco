import React from 'react';
import { Status } from '../ui';
import { formatVersionDate } from './versionFormat';

const HEADER_STYLE = { color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' };
const ROW_STYLE = { borderBottom: '1px solid var(--apb-border-row)' };

/** The draft (if any) and the published versions, with publish, activate and restore actions. */
const VersionHistoryTable = ({ state: v, translate, onRevert }) => {
  const { versions, draftVersion, selectedVersion, setSelectedVersion, handlePublishDraft, handleSetActiveVersion } = v;
  const published = versions.filter((version) => !version.draft);

  return (
    <table className="min-w-full">
      <thead style={{ background: 'var(--apb-surface-sunken)' }}>
        <tr>
          <th scope="col" className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide" style={HEADER_STYLE}>
            Version
          </th>
          <th scope="col" className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide" style={HEADER_STYLE}>
            Status
          </th>
          <th scope="col" className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide" style={HEADER_STYLE}>
            Created
          </th>
          <th scope="col" className="px-4 py-2 text-right text-[11px] font-semibold uppercase tracking-wide" style={HEADER_STYLE}>
            Actions
          </th>
        </tr>
      </thead>
      <tbody>
        {draftVersion && (
          <tr key={draftVersion.id} style={ROW_STYLE}>
            <td className="px-4 py-2.5">
              <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                {translate('componentProps.script.version.draftLabel', 'Draft')}
              </div>
              {draftVersion.comment && (
                <div className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-md">
                  {draftVersion.comment}
                </div>
              )}
            </td>
            <td className="px-4 py-2.5 whitespace-nowrap">
              <Status tone="warning">Draft</Status>
            </td>
            <td className="px-4 py-2.5 text-xs tabular-nums text-gray-500 dark:text-gray-400 whitespace-nowrap">
              {formatVersionDate(draftVersion.createdAt || new Date())}
            </td>
            <td className="px-4 py-2.5 whitespace-nowrap">
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary btn-sm" onClick={handlePublishDraft}>
                  {translate('componentProps.script.version.publish', 'Publish')}
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    if (onRevert) onRevert(draftVersion);
                  }}
                >
                  {translate('componentProps.script.version.edit', 'Edit')}
                </button>
              </div>
            </td>
          </tr>
        )}

        {published.length === 0 ? (
          <tr>
            {/* eslint-disable-next-line house/no-loose-chrome -- empty state spans table */}
            <td colSpan={4} className="px-6 py-8 text-center text-xs text-gray-500 dark:text-gray-400">
              {translate('componentProps.script.version.noVersions', 'No published versions yet')}
            </td>
          </tr>
        ) : (
          published.map((version) => (
            <tr
              key={version.id}
              className={`hover:bg-gray-50 dark:hover:bg-gray-800/50 ${
                selectedVersion === version.id ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
              }`}
              style={ROW_STYLE}
            >
              <td className="px-4 py-2.5">
                <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  {`Version ${version.versionNumber}`}
                </div>
                {version.comment && (
                  <div className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-md">
                    {version.comment}
                  </div>
                )}
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                <Status tone={version.active ? 'ok' : 'idle'}>
                  {version.active ? 'Active' : 'Archived'}
                </Status>
              </td>
              <td className="px-4 py-2.5 text-xs tabular-nums text-gray-500 dark:text-gray-400 whitespace-nowrap">
                {formatVersionDate(version.createdAt || new Date())}
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                <div className="flex justify-end gap-2">
                  {!version.active && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => handleSetActiveVersion(version.versionNumber)}
                    >
                      {translate('componentProps.script.version.setActive', 'Set Active')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      setSelectedVersion(version.id);
                      if (onRevert) onRevert(version);
                    }}
                  >
                    {translate('componentProps.script.version.restore', 'Restore')}
                  </button>
                </div>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
};

export default VersionHistoryTable;
