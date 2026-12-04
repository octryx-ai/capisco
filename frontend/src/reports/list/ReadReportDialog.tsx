import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../components/ui';
import type { ReportParameter } from '../model/types';
import { paramsFromForm } from '../params/reportParams';
import { createPdf, listVisibleTenants, type ReportListEntry } from '../api/reportsApi';
import type { ApiError } from '../api/http';
import { ParamsForm } from '../workspace/ParamsForm';

const pdfErrorCode = (code: string) => code.replace(/^report\./, '').replace(/[^A-Za-z0-9.]/g, '');

/**
 * For a reader (every tenant user): choose the parameters of a published report, the server renders the PDF under the
 * reader's rights; shown here and downloadable. No editor, no draft.
 */
export const ReadReportDialog: React.FC<{ report: ReportListEntry | null; onClose: () => void }> = ({ report, onClose }) => {
  const { t, i18n } = useTranslation();
  const parameters: ReportParameter[] = report?.parameters || [];
  const [form, setForm] = useState<Record<string, string>>({});
  const [tenants, setTenants] = useState<{ id: number | string; name: string }[]>([]);
  const [url, setUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('report.pdf');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm({}); setUrl(null); setError(null);
    if (report && parameters.some(p => p.type === 'tenant')) {
      listVisibleTenants().then(list => setTenants(Array.isArray(list) ? list : [])).catch(() => setTenants([]));
    }
  }, [report?.id]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const render = () => {
    if (!report) return;
    setBusy(true); setError(null); setUrl(null);
    createPdf(report.id, paramsFromForm(parameters, form), i18n.language || 'en').then(result => {
      setUrl(URL.createObjectURL(result.blob));
      setFileName(result.fileName);
    }).catch((e: unknown) => {
      const err = e as ApiError;
      setError(err?.code ? t(`reports.pdf.error.${pdfErrorCode(err.code)}`, { defaultValue: err.message || err.code }) : String(e));
    }).finally(() => setBusy(false));
  };

  return (
    <Dialog open={!!report} onClose={onClose} width={url ? '64rem' : '32rem'}
      title={report?.title || report?.name || ''}
      description={t('reports.read.description', { defaultValue: 'Choose the values; the PDF shows the data you may see.' })}
      footer={<>
        {url && <a className="rb-btn" href={url} download={fileName}>{t('reports.pdf.download', { defaultValue: 'Download' })}</a>}
        <button type="button" className="rb-btn" onClick={onClose}>{t('reports.common.close', { defaultValue: 'Close' })}</button>
        <button type="button" className="rb-btn rb-btn--primary" onClick={render} disabled={busy}>
          {t('reports.read.create', { defaultValue: 'Create PDF' })}</button>
      </>}>
      <div className="rb" style={{ display: 'block', background: 'transparent' }}>
        <ParamsForm parameters={parameters} form={form} onChange={setForm} tenants={tenants} />
        {busy && <p className="rb-status" role="status">{t('reports.pdf.busy', { defaultValue: 'The PDF is being rendered...' })}</p>}
        {error && <p className="rb-notice rb-notice--error" role="alert">{error}</p>}
        {url && <iframe className="rb-pdf" src={url} title={t('reports.pdf.title', { defaultValue: 'PDF preview' })} />}
      </div>
    </Dialog>
  );
};
