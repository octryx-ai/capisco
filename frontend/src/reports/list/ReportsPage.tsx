import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Copy, ExternalLink, FileText, Palette as PaletteIcon, Pencil, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { appUrl } from '../../basePath';
import { createReportPage, duplicateReport, listReports, saveLayout, type ReportListEntry } from '../api/reportsApi';
import { defaultReport } from '../model/defaults';
import { emptyBody } from '../blocks/bodyOps';
import { ReadReportDialog } from './ReadReportDialog';
import { PageHeader, CxBadge, Loading } from '../../components/ui';
import '../workspace/workspace.css';
import type { TFunc } from '../../utils/translateFunction';

const formatLabel = (entry: ReportListEntry, t: TFunc) => {
  const size = entry.paper?.size || 'A4';
  const orientation = entry.paper?.orientation === 'landscape'
    ? t('reports.page.landscape', { defaultValue: 'Landscape' })
    : t('reports.page.portrait', { defaultValue: 'Portrait' });
  return `${size} ${orientation}`;
};

/**
 * "Reports": every report the reader may see (GET /api/reports), with draft / published state. Creating and
 * copying are ADMIN, as creating any App Builder page; editors open what they may edit.
 */
export const ReportsPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const auth = useAuth() as any;
  const isAdmin = Array.isArray(auth?.user?.roles) && auth.user.roles.some((r: string) => r === 'ADMIN' || r === 'ROLE_ADMIN');
  const [reports, setReports] = useState<ReportListEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<ReportListEntry | null>(null);

  const load = useCallback(() => {
    listReports().then(list => { setReports(Array.isArray(list) ? list : []); setError(null); })
      .catch((e: any) => { setReports([]); setError(e?.message || String(e)); });
  }, []);
  useEffect(load, [load]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName.trim() || t('reports.list.newDefault', { defaultValue: 'New report' });
    setBusy(true);
    try {
      const page = await createReportPage(name);
      const layout = { containers: emptyBody(), queries: [], settings: { pageType: 'report', report: defaultReport(name) } };
      await saveLayout(page.id, JSON.stringify(layout), 'report created');
      navigate(`/reports/${page.id}/edit`);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (entry: ReportListEntry) => {
    setBusy(true);
    try {
      const id = await duplicateReport(entry, t('reports.list.copyName', { defaultValue: '{{name}} (copy)', name: entry.title || entry.name }));
      navigate(`/reports/${id}/edit`);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('reports.list.title', { defaultValue: 'Reports' })}
        description="Run, parameterize and export published reports as PDF."
      >
        {isAdmin && (
          <form className="flex items-center gap-2" onSubmit={create}>
            <input
              type="text"
              aria-label={t('reports.list.newName', { defaultValue: 'Name of the new report' })}
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder={t('reports.list.newPlaceholder', { defaultValue: 'e.g. Monthly sales report' })}
              className="input input-sm w-56"
            />
            <button type="submit" className="btn-primary btn-sm shrink-0" disabled={busy}>
              <Plus size={14} className="mr-1" />
              {t('reports.list.create', { defaultValue: 'New report' })}
            </button>
          </form>
        )}
        {isAdmin && (
          <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => navigate('/reports/brands')}>
            <PaletteIcon size={14} className="mr-1" />
            {t('reports.list.brands', { defaultValue: 'Report designs' })}
          </button>
        )}
      </PageHeader>

      {error && (
        <div
          className="rounded border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-2 text-xs text-red-700 dark:text-red-300"
          role="alert"
        >
          {error}
        </div>
      )}

      {reports === null ? (
        <Loading label={t('reports.list.loading', { defaultValue: 'Loading reports...' })} />
      ) : reports.length === 0 ? (
        <div
          className="rounded border px-6 py-10 text-center"
          style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
        >
          <FileText size={20} className="mx-auto text-gray-400 mb-2" aria-hidden="true" />
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
            {t('reports.list.empty', { defaultValue: 'No reports yet' })}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {isAdmin
              ? t('reports.list.emptyAdmin', { defaultValue: 'Create the first one above.' })
              : t('reports.list.emptyUser', { defaultValue: 'An administrator creates reports; you see them here once you may.' })}
          </p>
        </div>
      ) : (
        <div
          className="rounded border overflow-hidden"
          style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
        >
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead style={{ background: 'var(--apb-surface-sunken)' }}>
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                  >
                    {t('reports.list.name', { defaultValue: 'Report' })}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                  >
                    {t('reports.list.format', { defaultValue: 'Format' })}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                  >
                    {t('reports.list.parameters', { defaultValue: 'Parameters' })}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                  >
                    {t('reports.list.state', { defaultValue: 'State' })}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2 text-right text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--apb-muted)', borderBottom: '1px solid var(--apb-border)' }}
                  >
                    {t('reports.list.actions', { defaultValue: 'Actions' })}
                  </th>
                </tr>
              </thead>
              <tbody>
                {reports.map(r => (
                  <tr
                    key={r.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                    style={{ borderBottom: '1px solid var(--apb-border-row)' }}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <FileText size={15} className="text-gray-400 shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                            {r.title || r.name}
                          </div>
                          {r.title && r.title !== r.name ? (
                            <div className="text-xs text-gray-500 dark:text-gray-400 truncate">{r.name}</div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-gray-600 dark:text-gray-400 whitespace-nowrap">
                      {formatLabel(r, t)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-gray-600 dark:text-gray-400">
                      {(r.parameters || []).map(p => p.label || p.name).join(', ') || '—'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {r.activeVersion ? (
                          <CxBadge tone="ok">
                            {t('reports.list.published', { defaultValue: 'Published {{v}}', v: r.activeVersionLabel || r.activeVersion })}
                          </CxBadge>
                        ) : (
                          <CxBadge tone="warn">
                            {t('reports.list.draftOnly', { defaultValue: 'Draft only' })}
                          </CxBadge>
                        )}
                        {r.draftVersion && r.activeVersion ? (
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            {t('reports.list.draft', { defaultValue: 'draft {{v}}', v: r.draftVersionLabel || r.draftVersion })}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {r.activeVersion && (
                          <button type="button" className="btn-primary btn-sm" onClick={() => setReading(r)}>
                            <FileText size={13} className="mr-1" />
                            {t('reports.read.open', { defaultValue: 'Create PDF' })}
                          </button>
                        )}
                        {r.activeVersion && r.canEdit !== false && (
                          <a
                            className="btn-secondary btn-sm"
                            href={appUrl(`/reports/${r.id}/print`)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink size={13} className="mr-1" />
                            {t('reports.list.print', { defaultValue: 'Print view' })}
                          </a>
                        )}
                        {r.canEdit !== false && (
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => navigate(`/reports/${r.id}/edit`)}
                            title={t('reports.list.open', { defaultValue: 'Open' })}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => void copy(r)}
                            disabled={busy}
                            title={t('reports.list.duplicate', { defaultValue: 'Duplicate' })}
                          >
                            <Copy size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <ReadReportDialog report={reading} onClose={() => setReading(null)} />
    </div>
  );
};

export default ReportsPage;
