import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { fetchMigrationReport, ownershipError } from './ownershipApi';
import './workspaceOwnership.css';

interface ApplicationLine { application: string; workspace: string | null; hint?: string }
interface ObjectLine { kind: string; name: string; owner: string; assignedTo: string[]; hint?: string }
interface Report { ran: boolean; ranAt?: string; applications?: ApplicationLine[]; objects?: ObjectLine[] }

/** What the one-time ownership migration decided: where each application and object went, with hints. */
const MigrationReportPanel: React.FC = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || report) return;
    fetchMigrationReport(getBackendUrl(), getApiHeaders()).then(setReport).catch(e => setError(ownershipError(e)));
  }, [open, report, getBackendUrl, getApiHeaders]);

  const hints = (report?.applications || []).filter(a => a.hint).length + (report?.objects || []).filter(o => o.hint).length;
  return (
    <details className="own-panel" data-testid="migration-report" onToggle={e => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary><h3 style={{ display: 'inline' }}>{t('ownership.report.title', { defaultValue: 'Ownership migration report' })}</h3></summary>
      {error && <p className="own-error">{error}</p>}
      {report && !report.ran && <p className="own-hint">{t('ownership.report.none', { defaultValue: 'The migration has not run here.' })}</p>}
      {report?.ran && (
        <>
          <p className="own-hint">
            {t('ownership.report.summary', {
              defaultValue: 'Ran {{at}}: {{apps}} applications, {{objects}} objects, {{hints}} hints. Nothing was renamed.',
              at: report.ranAt, apps: report.applications?.length || 0, objects: report.objects?.length || 0, hints
            })}
          </p>
          <table className="own-table">
            <thead>
              <tr>
                <th>{t('ownership.report.application', { defaultValue: 'Application' })}</th>
                <th>{t('ownership.report.workspace', { defaultValue: 'Workspace' })}</th>
                <th>{t('ownership.report.hint', { defaultValue: 'Hint' })}</th>
              </tr>
            </thead>
            <tbody>
              {(report.applications || []).map(a => (
                <tr key={a.application}><td>{a.application}</td><td>{a.workspace || '—'}</td><td>{a.hint || ''}</td></tr>
              ))}
            </tbody>
          </table>
          <table className="own-table">
            <thead>
              <tr>
                <th>{t('ownership.report.object', { defaultValue: 'Object' })}</th>
                <th>{t('ownership.report.owner', { defaultValue: 'Owner' })}</th>
                <th>{t('ownership.report.assigned', { defaultValue: 'Assigned to' })}</th>
                <th>{t('ownership.report.hint', { defaultValue: 'Hint' })}</th>
              </tr>
            </thead>
            <tbody>
              {(report.objects || []).map(o => (
                <tr key={`${o.kind}-${o.name}`}>
                  <td>{o.name}<div className="own-hint">{o.kind}</div></td>
                  <td>{o.owner}</td>
                  <td>{o.assignedTo.join(', ') || '—'}</td>
                  <td>{o.hint || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </details>
  );
};

export default MigrationReportPanel;
