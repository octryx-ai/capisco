import React, { useCallback, useEffect, useState } from 'react';
import { useAppBuilderStore } from '../../appbuilder/store';
import { usePageDataBridge } from '../../appbuilder/hooks/usePageData';
import { PageIdentityContext } from '../../appbuilder/hooks/PageIdentityContext';
import type { BrandFont, BrandProfile } from '../model/types';
import type { ReportLayout } from '../model/layoutDoc';
import { ReportDocument, type LayoutInfo } from './ReportDocument';
import { applyReportValues, clearReportValues } from './runtime';
import { useReportReady } from './useReportReady';

export interface PrintRunning {
  title: string;
  language: string;
  parameters: Record<string, any>;
  generatedAt: string;
}

interface Props {
  pageId: number;
  layout: ReportLayout;
  brand: BrandProfile | null;
  fonts?: BrandFont[];
  running: PrintRunning;
  values: Record<string, unknown>;
  /** Called once when every query has answered and the pages stand (or on the first error). */
  onDone?: (state: { pages: number } | { error: string }) => void;
}

/**
 * The published report as print pages - no application chrome. The queries run as registered statements of the
 * published version (the server takes the SQL from it), with the report's page values.
 */
export const ReportPrintView: React.FC<Props> = ({ pageId, layout, brand, fonts, running, values, onDone }) => {
  const setContainers = useAppBuilderStore(s => s.setContainers);
  const setSettings = useAppBuilderStore(s => s.setSettings);
  const setMode = useAppBuilderStore(s => s.setMode);
  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState<LayoutInfo>({ pages: 0, overflow: [], signature: '' });

  useEffect(() => {
    const w = window as any;
    w.appBuilderPageId = pageId;
    w.appBuilderRegistered = true;
    applyReportValues(values, running.parameters, { title: running.title, generatedAt: running.generatedAt });
    setMode('preview');
    setSettings(layout.settings as Record<string, string>);
    setContainers(layout.containers, { pushToHistory: false, syncSelection: false });
    setReady(true);
    return () => {
      w.appBuilderRegistered = false;
      w.appBuilderPageId = undefined;
      clearReportValues();
      setContainers([], { pushToHistory: false, syncSelection: false });
      setSettings({});
      setMode('edit');
    };
  }, [pageId, layout, values, running, setContainers, setSettings, setMode]);

  usePageDataBridge(layout.queries, ready);
  const onLayout = useCallback((next: LayoutInfo) => setInfo(next), []);
  useReportReady({ enabled: ready && !!onDone, signature: info.signature, pages: info.pages, onDone: state => onDone?.(state) });

  const containers = useAppBuilderStore(s => s.containers);
  if (!ready) return null;
  return (
    <PageIdentityContext.Provider value={pageId}>
      <div className="rp-print-root" lang={running.language}>
        <ReportDocument
          containers={containers}
          report={layout.report}
          brand={brand}
          fonts={fonts}
          running={{
            title: running.title,
            language: running.language,
            parameters: running.parameters,
            definitions: layout.report.parameters,
            brand,
            generatedAt: running.generatedAt
          }}
          mode="print"
          pageId={pageId}
          onLayout={onLayout}
        />
      </div>
    </PageIdentityContext.Provider>
  );
};

export default ReportPrintView;
