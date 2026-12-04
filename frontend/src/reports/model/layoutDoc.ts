import type { Container } from '../../appbuilder/types';
import type { PageQueryDef } from '../../appbuilder/store/slices/pageQuerySlice';
import type { ReportSettings } from './types';
import { isReportSettings, normalizeReport } from './defaults';

/** A report page's layout document read into its parts. */
export interface ReportLayout {
  containers: Container[];
  queries: PageQueryDef[];
  settings: Record<string, any>;
  report: ReportSettings;
  isReport: boolean;
}

export const parseReportLayout = (layoutJson: string | undefined | null, pageName?: string): ReportLayout => {
  let doc: any = {};
  try { doc = JSON.parse(layoutJson || '{}') || {}; } catch { doc = {}; }
  const settings = doc.settings && typeof doc.settings === 'object' && !Array.isArray(doc.settings) ? doc.settings : {};
  return {
    containers: Array.isArray(doc.containers) ? doc.containers : [],
    queries: Array.isArray(doc.queries) ? doc.queries : [],
    settings,
    report: normalizeReport(settings.report, pageName),
    isReport: isReportSettings(settings)
  };
};

/** settings with the report marked and its print settings in place - everything else in settings stays. */
export const withReportSettings = (settings: Record<string, any>, report: ReportSettings): Record<string, any> => ({
  ...settings,
  pageType: 'report',
  report
});
