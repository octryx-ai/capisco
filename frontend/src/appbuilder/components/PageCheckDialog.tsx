import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, RefreshCw, StopCircle, Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DialogShell } from '../../components/ui';
import { countResults } from '../utils/pageCheck';
import { countFindings } from '../utils/pageCheckStatic';
import { PageCheckFindingRow } from './pagecheck/PageCheckFindingRow';
import { PageCheckResultRow } from './pagecheck/PageCheckResultRow';
import { privacyHintText } from './pagecheck/privacyHintText';
import { usePageCheckRun, type PageCheckRevision } from './pagecheck/usePageCheckRun';
import { useResolvedPageName } from './pagecheck/useResolvedPageName';

/*
 * "Check page" - the report: the static findings from the layout, then whether every stored query still runs.
 * The head says AS WHOM the check ran; colours use Tailwind tones so the central dark-mode table in index.css applies.
 */

interface Props {
  pageId: string | number;
  pageName: string;
  /** The layout in the editor - unsaved, as the user sees it right now. */
  editorLayout?: () => unknown;
  onClose: () => void;
}

export const PageCheckDialog: React.FC<Props> = ({ pageId, pageName, editorLayout, onClose }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [revision, setRevision] = useState<PageCheckRevision>(editorLayout ? 'editor' : 'published');
  const [findingsOnly, setFindingsOnly] = useState(false);
  const [resolvedPageName, setResolvedPageName] = useResolvedPageName(pageId, pageName, t);
  const {
    running, error, results, findings, privacy, environmentRunning, total, durationMs, start, cancel
  } = usePageCheckRun({ pageId, revision, editorLayout, t, setPageName: setResolvedPageName });

  const roles: string[] = Array.isArray(user?.roles)
    ? user!.roles.map((r: string) => String(r).replace(/^ROLE_/, ''))
    : [];
  const isAdmin = roles.includes('ADMIN');

  const tally = countResults(results);
  const statics = countFindings(findings);
  const visible = findingsOnly ? results.filter(b => b.outcome !== 'green') : results;
  // Errors first: what is wrong in every environment belongs at the top.
  const sortedFindings = [...findings].sort(
    (a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));

  return (
    <DialogShell onClose={onClose} width="56rem" labelledBy="page-check-title">
      <div className="flex flex-col text-gray-800 dark:text-gray-100">

        {/* Head: what, which revision, as whom */}
        <div className="flex items-start justify-between border-b border-gray-200 p-4 dark:border-gray-700">
          <div>
            <h2 id="page-check-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
              {t('pageCheck.title', { defaultValue: 'Check page' })}: {resolvedPageName || pageName}
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t('pageCheck.checkedAs', {
                defaultValue: 'Checked as {{user}} ({{roles}})',
                user: user?.username || '?',
                roles: roles.length > 0 ? roles.join(', ') : '-'
              })}
              {isAdmin && (
                <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                  {t('pageCheck.adminNotice', {
                    defaultValue: 'ADMIN — the tenant filter was not active'
                  })}
                </span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn-icon"
            title={t('common.close', { defaultValue: 'Close' })}
          >
            <X size={18} />
          </button>
        </div>

        {/* Controls: revision, run, filter */}
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-2 text-xs dark:border-gray-700">
          <select
            value={revision}
            onChange={(e) => setRevision(e.target.value as PageCheckRevision)}
            disabled={running}
            className="input input-sm"
            title={t('pageCheck.versionTitle', { defaultValue: 'Which version of the layout to check' })}
          >
            {editorLayout && (
              <option value="editor">{t('pageCheck.version.editor', { defaultValue: 'As shown in the editor' })}</option>
            )}
            <option value="draft">{t('pageCheck.version.draft', { defaultValue: 'Saved draft' })}</option>
            <option value="published">{t('pageCheck.version.published', { defaultValue: 'Published' })}</option>
          </select>

          {running ? (
            <button
              onClick={cancel}
              className="btn-secondary btn-sm gap-1"
            >
              <StopCircle size={13} /> {t('common.cancel', { defaultValue: 'Cancel' })}
            </button>
          ) : (
            <button
              onClick={() => void start()}
              className="btn-secondary btn-sm gap-1"
            >
              <RefreshCw size={13} /> {t('pageCheck.runAgain', { defaultValue: 'Run again' })}
            </button>
          )}

          <span className="ml-auto flex items-center gap-2">
            <span className={statics.error > 0
              ? 'rounded bg-red-50 px-1.5 py-0.5 text-red-800'
              : 'text-gray-500 dark:text-gray-400'}>
              {t('pageCheck.static.errorCount', { defaultValue: '{{n}} in the layout', n: statics.error })}
            </span>
            <span className={statics.hints > 0
              ? 'rounded bg-amber-50 px-1.5 py-0.5 text-amber-900'
              : 'text-gray-500 dark:text-gray-400'}>
              {t('pageCheck.static.hintCount', { defaultValue: '{{n}} to look at', n: statics.hints })}
            </span>
            {/* eslint-disable-next-line house/text-tone-needs-contrast -- a
                rule between two counters, not information: it separates, and
                a darker one would compete with the numbers beside it. */}
            <span className="text-gray-300 dark:text-gray-600">|</span>
            <span className="rounded bg-green-50 px-1.5 py-0.5 text-green-800">
              {t('pageCheck.green', { defaultValue: '{{n}} ok', n: tally.green })}
            </span>
            <span className={tally.red > 0 ? 'rounded bg-red-50 px-1.5 py-0.5 text-red-800' : 'text-gray-500 dark:text-gray-400'}>
              {t('pageCheck.red', { defaultValue: '{{n}} failed', n: tally.red })}
            </span>
            <span className={tally.grey > 0 ? 'rounded bg-gray-100 px-1.5 py-0.5 text-gray-700' : 'text-gray-500 dark:text-gray-400'}>
              {t('pageCheck.grey', { defaultValue: '{{n}} not checked', n: tally.grey })}
            </span>
            <label className="flex items-center gap-1 text-gray-600 dark:text-gray-300">
              <input type="checkbox" checked={findingsOnly} onChange={(e) => setFindingsOnly(e.target.checked)} />
              {t('pageCheck.findingsOnly', { defaultValue: 'Findings only' })}
            </label>
          </span>
        </div>

        {/* Progress: a check run is itself load - it runs in sequence */}
        {running && (
          <div className="px-4 pt-2 text-xs text-gray-500 dark:text-gray-400">
            {t('pageCheck.progress', {
              defaultValue: 'Checking {{done}} of {{total}} queries…',
              done: results.length,
              total: total || '?'
            })}
          </div>
        )}

        {error && (
          <div className="m-4 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* The report */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Stage 1: from the layout, without a database */}
          <div className="mb-3">
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {t('pageCheck.static.title', { defaultValue: 'From the layout' })}
              {environmentRunning && (
                <span className="ml-2 font-normal normal-case">
                  {t('pageCheck.static.loading', { defaultValue: '(checking menus, links and translations…)' })}
                </span>
              )}
            </h3>
            {findings.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {t('pageCheck.static.nothingFound', {
                  defaultValue: 'Nothing to report: placeholders resolve, every tile has a query, '
                    + 'links point at existing pages, headers are maintained.'
                })}
              </p>
            ) : (
              <ul className="space-y-1">
                {sortedFindings.map(f => (
                  <li key={f.key}><PageCheckFindingRow finding={f} /></li>
                ))}
              </ul>
            )}
          </div>

          {privacy.length > 0 && (
            <div className="mb-3" data-testid="page-check-privacy">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {t('pageCheck.privacy.title', { defaultValue: 'Personal data' })}
              </h3>
              <ul className="space-y-1">
                {privacy.map(h => (
                  <li key={h.key} className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-900">
                    <Info size={13} className="mt-0.5 flex-shrink-0" />
                    <span>{privacyHintText(t, h)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t('pageCheck.queries.title', { defaultValue: 'Stored queries' })}
          </h3>
          {!running && results.length === 0 && !error && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t('pageCheck.noQueries', { defaultValue: 'This page has no queries stored in it.' })}
            </p>
          )}
          <ul className="space-y-1">
            {visible.map((b) => (
              <li key={b.query.key}>
                <PageCheckResultRow result={b} />
              </li>
            ))}
          </ul>
        </div>

        {/* Foot: what this stage does NOT check, so nobody trusts the green tick further than it goes */}
        <div className="border-t border-gray-200 px-4 py-2 text-[11px] text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {durationMs !== null && (
            <span className="mr-2">
              {t('pageCheck.duration', { defaultValue: '{{n}} queries in {{s}} s',
                n: results.length, s: (durationMs / 1000).toFixed(1) })}
            </span>
          )}
          {t('pageCheck.scope', {
            defaultValue: 'Checked: the layout itself (placeholders, tiles without a query, field mapping, '
              + 'links, headers, reachability) '
              + 'and whether each stored query still runs (LIMIT 1, placeholders as SQL NULL). '
              + 'Not checked: row counts, plausibility of the values, or how the page behaves once it is open.'
          })}
        </div>
      </div>
    </DialogShell>
  );
};

export default PageCheckDialog;
