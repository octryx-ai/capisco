import React from 'react';
import { useTranslation } from 'react-i18next';
import { X as XIcon } from 'lucide-react';
import { DialogShell } from '../../ui';
import { internalVersion } from './pageVersionNumbers';
import { simpleLineDiff } from './versionLineDiff';

const VERSIONS_PREVIEW_COUNT = 15;

// Version list of one page with activation and a side-by-side diff of two picked versions.
const PageVersionsDialog = ({ pageVersions, activeVersionId }) => {
  const { t } = useTranslation();
  const { versionsModalFor, versions, showAllVersions, setShowAllVersions, diffSel, closeVersions, activateVersion, fetchDiff, toggleDiffVersion } =
    pageVersions;
  const shownVersions = showAllVersions ? versions : versions.slice(0, VERSIONS_PREVIEW_COUNT);

  return (
    <DialogShell onClose={closeVersions} width="56rem" labelledBy="versions-title">
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 id="versions-title" className="text-base font-semibold text-gray-900">
            {t('builder.versionsOf', { defaultValue: 'Versions of "{{name}}"', name: versionsModalFor.name })}
          </h2>
          <button onClick={closeVersions} className="btn-icon">
            <XIcon size={18} />
          </button>
        </div>
        <div className="overflow-x-auto border rounded">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  {t('builder.colVersion', { defaultValue: 'Version' })}
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  {t('builder.colStatus', { defaultValue: 'Status' })}
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  {t('builder.colComment', { defaultValue: 'Comment' })}
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  {t('builder.colAuthorDate', { defaultValue: 'Author / Date' })}
                </th>
                <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  {t('builder.colActions', { defaultValue: 'Actions' })}
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {shownVersions.map(v => {
                const isActive = activeVersionId != null && internalVersion(v.id) === activeVersionId;
                return (
                  <tr key={v.id} className={isActive ? 'bg-green-50/50' : undefined}>
                    <td className="px-4 py-2 text-sm font-medium">v{v.id}</td>
                    <td className="px-4 py-2">
                      {isActive ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          {t('builder.activeBadge', { defaultValue: 'Active' })}
                        </span>
                      ) : v.isPublished ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          {t('builder.publishedBadge', { defaultValue: 'Published' })}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                          {t('builder.draftBadge', { defaultValue: 'Draft' })}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-sm text-gray-700 max-w-xs truncate" title={v.comment}>
                      {v.comment}
                    </td>
                    <td className="px-4 py-2 text-sm text-gray-600">
                      <div>{v.author}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{v.timestamp ? new Date(v.timestamp).toLocaleString() : ''}</div>
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {v.isPublished && !isActive && (
                        <button onClick={() => activateVersion(versionsModalFor.id, v.id)} className="btn-link mr-3">
                          {t('builder.activate', { defaultValue: 'Activate' })}
                        </button>
                      )}
                      <label className="text-gray-600 text-sm">
                        <input
                          type="checkbox"
                          className="mr-1"
                          checked={diffSel.from === v.id || diffSel.to === v.id}
                          onChange={e => toggleDiffVersion(v.id, e.target.checked)}
                        />{' '}
                        {t('builder.selectForDiff', { defaultValue: 'Compare' })}
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            {versions.length > VERSIONS_PREVIEW_COUNT && (
              <button onClick={() => setShowAllVersions(s => !s)} className="btn-link">
                {showAllVersions
                  ? t('builder.showLatestOnly', { defaultValue: 'Show latest {{count}} only', count: VERSIONS_PREVIEW_COUNT })
                  : t('builder.showAllVersions', { defaultValue: 'Show all {{count}} versions', count: versions.length })}
              </button>
            )}
            <div className="text-sm text-gray-600">{t('builder.diffHint', { defaultValue: 'Select two versions to compare.' })}</div>
          </div>
          <button disabled={!(diffSel.from && diffSel.to)} onClick={() => fetchDiff(versionsModalFor.id, diffSel.from, diffSel.to)} className="btn-secondary">
            {t('builder.showDiff', { defaultValue: 'Show differences' })}
          </button>
        </div>
        {diffSel.yaml && (
          <div className="mt-4">
            <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">
              {t('builder.diffTitle', { defaultValue: 'Differences v{{from}} → v{{to}} (changed lines highlighted)', from: diffSel.from, to: diffSel.to })}
            </div>
            <div className="border rounded overflow-auto max-h-80">
              <table className="min-w-full text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-1.5 text-left">v{diffSel.from}</th>
                    <th className="px-3 py-1.5 text-left">v{diffSel.to}</th>
                  </tr>
                </thead>
                <tbody>
                  {simpleLineDiff(diffSel.yaml.from, diffSel.yaml.to)
                    .filter(r => r.cls)
                    .map((r, idx) => (
                      <tr key={idx} className={r.cls}>
                        <td className="px-3 py-1.5 whitespace-pre">{r.left}</td>
                        <td className="px-3 py-1.5 whitespace-pre">{r.right}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DialogShell>
  );
};

export default PageVersionsDialog;
