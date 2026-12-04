import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../components/ui';
import type { ReportParameter, ResolvedParameters } from '../model/types';
import { formFromParams, paramsFromForm, type ParamRequest } from '../params/reportParams';
import { checkLayout, createPdf, type ReportCheck } from '../api/reportsApi';
import { ApiError } from '../api/http';
import { ParamsForm } from './ParamsForm';

/** "Test parameters": values in, the server resolves them, the pages show the report with them. */
export const ParamsDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  parameters: ReportParameter[];
  values: ParamRequest;
  resolved: ResolvedParameters | null;
  error: string | null;
  onApply: (values: ParamRequest) => Promise<boolean>;
  tenants?: { id: number | string; name: string }[];
}> = ({ open, onClose, parameters, values, resolved, error, onApply, tenants }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setForm(formFromParams(parameters, values));
  }, [open, parameters, values]);
  const apply = async () => {
    setBusy(true);
    const ok = await onApply(paramsFromForm(parameters, form));
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="32rem"
      title={t('reports.params.title', { defaultValue: 'Test parameters' })}
      description={t('reports.params.description', { defaultValue: 'The pages show the report with these values - as a recipient would get it.' })}
      footer={
        <>
          <button type="button" className="rb-btn" onClick={onClose}>
            {t('reports.common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="button" className="rb-btn rb-btn--primary" onClick={apply} disabled={busy}>
            {t('reports.params.apply', { defaultValue: 'Show report' })}
          </button>
        </>
      }
    >
      <div className="rb" style={{ display: 'block', background: 'transparent' }}>
        <ParamsForm parameters={parameters} form={form} onChange={setForm} tenants={tenants} />
        {error && (
          <p className="rb-notice rb-notice--error" role="alert" style={{ marginTop: 10 }}>
            {error}
          </p>
        )}
        {resolved && Object.keys(resolved.parameters || {}).length > 0 && (
          <>
            <p className="rb-lbl" style={{ marginTop: 12 }}>
              {t('reports.params.current', { defaultValue: 'Currently shown' })}
            </p>
            <dl className="rb-kv">
              {Object.entries(resolved.parameters).map(([name, value]) => (
                <React.Fragment key={name}>
                  <dt>{parameters.find(p => p.name === name)?.label || name}</dt>
                  <dd>{typeof value === 'object' && value ? String((value as any).label ?? (value as any).name ?? JSON.stringify(value)) : String(value)}</dd>
                </React.Fragment>
              ))}
            </dl>
          </>
        )}
      </div>
    </Dialog>
  );
};

const pdfErrorCode = (code: string) => code.replace(/^report\./, '').replace(/[^A-Za-z0-9.]/g, '');

/** "PDF preview": the server renders the PUBLISHED version with these values; the PDF shows here. */
export const PdfDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  pageId: number;
  values: ParamRequest;
  published: boolean;
  dirty: boolean;
  language: string;
}> = ({ open, onClose, pageId, values, published, dirty, language }) => {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ pages: number | null; renderMs: number | null; fileName: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    let made: string | null = null;
    setUrl(null);
    setMeta(null);
    setError(null);
    if (!published) return undefined;
    setBusy(true);
    createPdf(pageId, values, language)
      .then(result => {
        if (cancelled) return;
        made = URL.createObjectURL(result.blob);
        setUrl(made);
        setMeta({ pages: result.pages, renderMs: result.renderMs, fileName: result.fileName });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err = e as ApiError;
        setError(err?.code ? t(`reports.pdf.error.${pdfErrorCode(err.code)}`, { defaultValue: err.message || err.code }) : String(e));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [open, pageId, JSON.stringify(values), published, language]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="64rem"
      title={t('reports.pdf.title', { defaultValue: 'PDF preview' })}
      description={t('reports.pdf.description', {
        defaultValue: 'The server renders the published version with the tested parameters - exactly the PDF a recipient gets.'
      })}
      footer={
        <>
          {url && meta && (
            <a className="rb-btn" href={url} download={meta.fileName}>
              {t('reports.pdf.download', { defaultValue: 'Download' })}
            </a>
          )}
          <button type="button" className="rb-btn" onClick={onClose}>
            {t('reports.common.close', { defaultValue: 'Close' })}
          </button>
        </>
      }
    >
      <div className="rb" style={{ display: 'block', background: 'transparent' }}>
        {!published && (
          <p className="rb-notice">{t('reports.pdf.notPublished', { defaultValue: 'A PDF is made from the published version. Publish the report first.' })}</p>
        )}
        {published && dirty && <p className="rb-notice">{t('reports.pdf.dirty', { defaultValue: 'Unsaved or unpublished changes are not in this PDF.' })}</p>}
        {busy && (
          <p className="rb-status" role="status">
            {t('reports.pdf.busy', { defaultValue: 'The PDF is being rendered...' })}
          </p>
        )}
        {error && (
          <p className="rb-notice rb-notice--error" role="alert">
            {error}
          </p>
        )}
        {meta && (
          <p className="rb-status">
            {t('reports.pdf.meta', { defaultValue: '{{pages}} pages, rendered in {{ms}} ms', pages: meta.pages ?? '?', ms: meta.renderMs ?? '?' })}
          </p>
        )}
        {url && <iframe className="rb-pdf" src={url} title={t('reports.pdf.title', { defaultValue: 'PDF preview' })} />}
      </div>
    </Dialog>
  );
};

/** "Check report": personal data and tenant scope of what is on screen (unsaved included). */
export const CheckDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  pageId: number;
  layoutJson: () => string;
  onResult: (check: ReportCheck) => void;
}> = ({ open, onClose, pageId, layoutJson, onResult }) => {
  const { t } = useTranslation();
  const [check, setCheck] = useState<ReportCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setCheck(null);
    setError(null);
    checkLayout(pageId, layoutJson())
      .then(result => {
        if (cancelled) return;
        setCheck(result);
        onResult(result);
      })
      .catch((e: any) => {
        if (!cancelled) setError(e?.message || String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [open, pageId]);
  const tone = (v: boolean) => (v ? 'rb-ok' : 'rb-bad');
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width="44rem"
      title={t('reports.check.title', { defaultValue: 'Check report' })}
      description={t('reports.check.description', { defaultValue: 'Personal data and tenant scope of the report as it is on screen now.' })}
      footer={
        <button type="button" className="rb-btn" onClick={onClose}>
          {t('reports.common.close', { defaultValue: 'Close' })}
        </button>
      }
    >
      <div className="rb" style={{ display: 'block', background: 'transparent' }}>
        {!check && !error && (
          <p className="rb-status" role="status">
            {t('reports.check.running', { defaultValue: 'Checking...' })}
          </p>
        )}
        {error && (
          <p className="rb-notice rb-notice--error" role="alert">
            {error}
          </p>
        )}
        {check && (
          <>
            <dl className="rb-kv">
              <dt>{t('reports.check.personalData', { defaultValue: 'Personal data' })}</dt>
              <dd className={check.personalData === 'none' ? 'rb-ok' : check.personalData === 'present' ? 'rb-bad' : 'rb-warn'}>
                {t(`reports.check.personal.${check.personalData}`, { defaultValue: check.personalData })}
              </dd>
              <dt>{t('reports.check.tenantScope', { defaultValue: 'Tenant scope' })}</dt>
              <dd className={tone(check.tenantScoped)}>{t(`reports.check.scope.${check.tenantScope}`, { defaultValue: check.tenantScope })}</dd>
              <dt>{t('reports.check.attachment', { defaultValue: 'PDF as attachment' })}</dt>
              <dd className={tone(check.attachmentAllowed)}>
                {check.attachmentAllowed
                  ? t('reports.check.allowed', { defaultValue: 'allowed' })
                  : t('reports.check.notAllowed', { defaultValue: 'not allowed - secured link only' })}
              </dd>
            </dl>
            {check.personalColumns?.length > 0 && (
              <>
                <p className="rb-lbl" style={{ marginTop: 12 }}>
                  {t('reports.check.columns', { defaultValue: 'Personal columns' })}
                </p>
                <ul className="rb-findings">
                  {check.personalColumns.map((c, i) => (
                    <li key={i}>
                      <code>
                        {c.statement ? `${c.statement}.` : ''}
                        {c.column}
                      </code>{' '}
                      - {t(`reports.check.reason.${c.reason}`, { defaultValue: c.reason })}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="rb-lbl" style={{ marginTop: 12 }}>
              {t('reports.check.findings', { defaultValue: 'Findings' })}
            </p>
            {check.findings?.length ? (
              <ul className="rb-findings">
                {check.findings.map((f, i) => (
                  <li key={i}>
                    <b className={f.severity === 'error' ? 'rb-bad' : f.severity === 'hint' ? '' : 'rb-warn'}>
                      {t(`reports.check.severity.${f.severity}`, { defaultValue: f.severity })}
                    </b>{' '}
                    {f.rule
                      ? t(`reportCheck.${String(f.rule).replace(/^report\./, '')}`, { defaultValue: f.message || f.rule, ...(f.values || {}) })
                      : f.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rb-ok">{t('reports.check.noFindings', { defaultValue: 'No findings.' })}</p>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
};
