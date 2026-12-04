import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import '../../appbuilder/modules';
import { fetchLayout, resolveParameters } from '../api/reportsApi';
import { effectiveBrand, listFonts } from '../api/brandApi';
import { parseReportLayout, type ReportLayout } from '../model/layoutDoc';
import type { BrandFont, BrandProfile, ResolvedParameters } from '../model/types';
import { paramsFromSearch, parameterFor } from '../params/reportParams';
import { ReportPrintView, type PrintRunning } from './ReportPrintView';

/**
 * <base>/reports/{pageId}/print?p.<name>=<value> in the reader's own session (without
 * ticket): the published report as print pages, parameters resolved by the server, the tenant's report design.
 * The same view the PDF renderer opens with a ticket (ReportRenderApp).
 */
export const ReportPrintPage: React.FC = () => {
  const { pageId: raw } = useParams<{ pageId: string }>();
  const pageId = Number(raw);
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
  const [state, setState] = useState<{
    layout: ReportLayout;
    resolved: ResolvedParameters;
    brand: BrandProfile | null;
    fonts?: BrandFont[];
    generatedAt: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const payload = await fetchLayout(pageId, true);
        const layout = parseReportLayout(payload?.layoutJson, payload?.name);
        const params = paramsFromSearch(layout.report.parameters, location.search);
        const resolved = await resolveParameters(pageId, params, language, 'published');
        const tenantParam = parameterFor(layout.report.parameters, 'tenant');
        const tenantId = tenantParam ? resolved.parameters?.[tenantParam.name]?.id : undefined;
        const [brand, fonts] = await Promise.all([effectiveBrand(tenantId).catch(() => null), listFonts().catch(() => undefined)]);
        if (!cancelled) setState({ layout, resolved, brand, fonts, generatedAt: new Date().toISOString() });
      } catch (e: any) {
        if (!cancelled) setError(e?.message || String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pageId, location.search, language]);

  const running = useMemo<PrintRunning | null>(
    () =>
      state
        ? {
            title: state.layout.report.title || '',
            language,
            parameters: state.resolved.parameters || {},
            generatedAt: state.generatedAt
          }
        : null,
    [state, language]
  );

  if (error) {
    return (
      <div role="alert" style={{ padding: 32, fontFamily: 'system-ui, sans-serif' }}>
        {t('reports.print.failed', { defaultValue: 'The report could not be opened: {{reason}}', reason: error })}
      </div>
    );
  }
  if (!state || !running) {
    return (
      <div style={{ padding: 32, fontFamily: 'system-ui, sans-serif', color: '#656c7a' }}>
        {t('reports.print.loading', { defaultValue: 'The report is being prepared...' })}
      </div>
    );
  }
  return (
    <ReportPrintView pageId={pageId} layout={state.layout} brand={state.brand} fonts={state.fonts} running={running} values={state.resolved.values || {}} />
  );
};

export default ReportPrintPage;
