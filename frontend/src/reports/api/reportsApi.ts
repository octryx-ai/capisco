import type { PaperSettings, ReportParameter, ResolvedParameters } from '../model/types';
import type { ParamRequest } from '../params/reportParams';
import { requestBlob, requestJson } from './http';
import { browserTimeZone } from '../../utils/timeZones';

/** The report endpoints and the App Builder page endpoints a report shares. */

export const REPORTS_DESIGN_ID = 'reports';

export interface ReportListEntry {
  id: number;
  name: string;
  slug?: string;
  applicationId?: number | null;
  designId?: string;
  owner?: string;
  activeVersion?: number | null;
  activeVersionLabel?: string | null;
  draftVersion?: number | null;
  draftVersionLabel?: string | null;
  publishedAt?: string | null;
  publishedBy?: string | null;
  title?: string | null;
  paper?: Partial<PaperSettings> | null;
  parameters?: ReportParameter[] | null;
  /** false for a reader (no EDIT): published reports only, opened as PDF. */
  canEdit?: boolean;
}

export const listReports = () => requestJson<ReportListEntry[]>('GET', '/api/reports');

/** A new App Builder page in the reports design (ADMIN). */
export const createReportPage = (name: string) =>
  requestJson<{ id: number; name: string }>('POST', `/api/appbuilder/v2/design/${REPORTS_DESIGN_ID}/pages`, { name, applicationId: null });

export const fetchLayout = (pageId: number | string, published = false) =>
  requestJson<{ layoutJson?: string; version?: number; name?: string }>(
    'GET',
    `/api/appbuilder/v2/pages/${pageId}/layout${published ? '?published=true' : ''}`
  );

export const saveLayout = (pageId: number | string, layoutJson: string, comment?: string) =>
  requestJson<any>('POST', `/api/appbuilder/v2/pages/${pageId}/layout${comment ? `?comment=${encodeURIComponent(comment)}` : ''}`, layoutJson);

export const publishReport = (pageId: number | string) => requestJson<any>('POST', `/api/appbuilder/v2/pages/${pageId}/publish`, {});

export const myPermissions = (pageId: number | string) =>
  requestJson<{ canEdit?: boolean; canPublish?: boolean; canView?: boolean }>('GET', `/api/appbuilder/v2/pages/${pageId}/permissions/mine`);

/** timeZone: the reader's IANA zone - relative dates ("today", "last month") resolve in it, not in the server's. */
export const resolveParameters = (pageId: number | string, params: ParamRequest, language: string, version: 'published' | 'draft' = 'published') =>
  requestJson<ResolvedParameters>('POST', `/api/reports/${pageId}/parameters/resolve`, { params, language, version, timeZone: browserTimeZone() });

export interface PdfResult {
  blob: Blob;
  pages: number | null;
  renderMs: number | null;
  sha256: string | null;
  version: string | null;
  fileName: string;
}

export const createPdf = async (pageId: number | string, params: ParamRequest, language: string): Promise<PdfResult> => {
  const { blob, headers } = await requestBlob('POST', `/api/reports/${pageId}/pdf`, { params, language, timeZone: browserTimeZone() });
  const disposition = headers.get('Content-Disposition') || '';
  const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] || `report-${pageId}.pdf`;
  const n = (h: string) => {
    const v = Number(headers.get(h));
    return Number.isFinite(v) && headers.get(h) !== null ? v : null;
  };
  return {
    blob,
    pages: n('X-Report-Pages'),
    renderMs: n('X-Report-Render-Ms'),
    sha256: headers.get('X-Report-Sha256'),
    version: headers.get('X-Report-Version'),
    fileName: name
  };
};

export type PersonalData = 'none' | 'present' | 'unknown';
export type TenantScope = 'parameter' | 'filtered' | 'unscoped';

export interface CheckFinding {
  rule: string;
  severity: 'error' | 'warning' | 'hint' | string;
  message?: string;
  textKey?: string;
  values?: Record<string, unknown>;
}

export interface ReportCheck {
  pageId: number;
  version: string;
  isReport: boolean;
  personalData: PersonalData;
  noPersonalData: boolean;
  tenantScope: TenantScope;
  tenantScoped: boolean;
  attachmentAllowed: boolean;
  personalColumns: { statement?: string; column: string; reason: string }[];
  findings: CheckFinding[];
  privacy?: unknown[];
}

/** The check of an unsaved layout (what is on screen). */
export const checkLayout = (pageId: number | string, layoutJson: string) => requestJson<ReportCheck>('POST', `/api/reports/${pageId}/check`, layoutJson);

/** Copy: a new page with the same layout (and the copy's own title). */
export const duplicateReport = async (source: ReportListEntry, name: string): Promise<number> => {
  const layout = await fetchLayout(source.id);
  const created = await createReportPage(name);
  let json = layout?.layoutJson || '{}';
  try {
    const doc = JSON.parse(json);
    if (doc?.settings?.report && typeof doc.settings.report === 'object') doc.settings.report.title = name;
    json = JSON.stringify(doc);
  } catch {
    /* an unreadable layout is copied as it is */
  }
  await saveLayout(created.id, json, 'copy');
  return created.id;
};

export interface VisibleTenant {
  id: number;
  name: string;
  externalKey?: string;
  parentId?: number | null;
  own?: boolean;
}

/** The tenants the reader sees (assigned + descendants; ADMIN all) - for tenant parameters and design scope. */
export const listVisibleTenants = () => requestJson<VisibleTenant[]>('GET', '/api/tenants/visible');
