import React, { useEffect, useMemo, useState } from 'react';
import '../../i18n';
import '../../appbuilder/modules';
import { fetchLayout } from '../api/reportsApi';
import { normalizeReport } from '../model/defaults';
import { parseReportLayout, type ReportLayout } from '../model/layoutDoc';
import type { BrandFont } from '../model/types';
import {
  installRenderHeader, loadRenderTranslations, redeemTicket, renderTicketOf, signalDone, type RenderContext
} from './runtime';
import { ReportPrintView, type PrintRunning } from './ReportPrintView';

/**
 * The print route in render mode (?rt=<ticket>) - mounted by App.js INSTEAD of the signed-in
 * application: no sign-in, no menu, no session check. It redeems the ticket once, then talks to Capisco only with
 * the render session header, inside the server's allow-list, and finally reports ready (or the error).
 */
let pendingTicket: string | null = null;
let session$: ReturnType<typeof redeemTicket> | null = null;

export const ReportRenderApp: React.FC = () => {
  const [state, setState] = useState<{ context: RenderContext; layout: ReportLayout; fonts?: BrandFont[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const ticket = pendingTicket ?? renderTicketOf(window.location.search);
    pendingTicket = ticket;
    // the ticket is single-use: out of the address bar and history right away
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('rt');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch { /* keep going */ }
    (async () => {
      try {
        if (!ticket) throw new Error('report.render.ticketInvalid');
        // once per page load, also when the effect runs twice (StrictMode): the ticket is single-use
        session$ = session$ || redeemTicket(ticket);
        const session = await session$;
        installRenderHeader(session.token);
        const context = session.context;
        await loadRenderTranslations(context.language || 'en');
        const payload = await fetchLayout(context.pageId, true);
        const parsed = parseReportLayout(payload?.layoutJson, context.name);
        // the version the ticket pins: its report settings win over a layout published in between
        const layout = context.report ? { ...parsed, report: normalizeReport(context.report, context.name) } : parsed;
        // fonts: the shipped ones (FALLBACK_FONTS) - the font list is outside the render session's allow-list
        if (!cancelled) setState({ context, layout });
      } catch (e: any) {
        const message = e?.message || String(e);
        if (!cancelled) setFailed(message);
        await signalDone({ error: message });
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const running = useMemo<PrintRunning | null>(() => state ? {
    title: state.layout.report.title || state.context.name || '',
    language: state.context.language || 'en',
    parameters: state.context.parameters || {},
    generatedAt: state.context.generatedAt || new Date().toISOString()
  } : null, [state]);

  if (failed) return <div role="alert" style={{ padding: 32, fontFamily: 'system-ui, sans-serif' }}>{failed}</div>;
  if (!state || !running) return null;
  return (
    <ReportPrintView pageId={state.context.pageId} layout={state.layout} brand={state.context.brand || null} fonts={state.fonts}
      running={running} values={state.context.values || {}} onDone={done => { void signalDone(done); }} />
  );
};

export default ReportRenderApp;
