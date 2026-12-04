import { useMemo } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { cachedGet } from '../utils/apiCache';

/**
 * The banner and help endpoints in one place. Where admin DTOs may name a field one of two ways, the mapping lives here
 * so screens never guess.
 */

export type BannerKind = 'INFO' | 'WARNING' | 'MAINTENANCE';
export type ActiveBanner = {
  uuid: string;
  kind: BannerKind;
  dismissible: boolean;
  title: string;
  message: string;
  linkUrl?: string | null;
  endsAt?: string | null;
  fallback?: boolean;
};
export type BannerText = { title: string; message: string };
export type BannerView = {
  uuid?: string;
  kind: BannerKind;
  dismissible: boolean;
  startsAt: string | null;
  endsAt: string | null;
  enabled: boolean;
  applicationId: number | null;
  roles: string[];
  linkUrl: string | null;
  texts: Record<string, BannerText>;
  status?: 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'DISABLED';
  dismissalCount?: number;
  revision?: number;
};

export type HelpDocument = {
  uuid: string;
  slug: string;
  title: string;
  html: string;
  language?: string;
  fallback?: boolean;
  matchedBy?: string;
};
export type HelpHit = { uuid: string; slug: string; title: string; snippet?: string };
export type TargetType = 'APPLICATION' | 'PAGE' | 'MENU_ITEM';
export type Assignment = { targetType: TargetType; targetId: number };
export type HelpContent = { title: string; draftJson: any; draftHtml: string; publishedHtml?: string | null; publishedAt?: string | null };
export type HelpPage = {
  uuid: string;
  slug: string;
  isDefault: boolean;
  revision?: number;
  publishedRevision?: number | null;
  contents: Record<string, HelpContent>;
  assignments: Assignment[];
};
/** The texts of a page in one language of the language management (keys help.<slug>.*). */
export type TextCounts = { total: number; translated: number; machine: number; manual: number; missing: number; outdated: number; manualOutdated: number };
/**
 * English (origin "source") is written in the editor; every other language comes from the language management:
 * published = readers get translated text, stale = some texts were made from an older English text.
 */
export type LanguageOrigin = 'source' | 'machine' | 'manual' | 'mixed' | 'missing' | 'legacy';
export type LanguageState = {
  draft: boolean;
  published: boolean;
  stale: boolean;
  unpublishedChanges?: boolean;
  origin?: LanguageOrigin;
  texts?: TextCounts;
};
/** The background translation of one page (the language management's synchronisation for its keys). */
export type TranslationJob = {
  language: string;
  state: 'queued' | 'running' | 'done' | 'failed';
  total: number;
  done: number;
  failed: number;
  message?: string;
};
export type HelpPreview = { language: string; title: string; html: string; translated: number; total: number };
/** Help is written in English; every other language is translated from it. */
export const SOURCE_LANGUAGE = 'en';
export type HelpPageSummary = HelpPage & {
  title?: string;
  published?: boolean;
  translationStatus?: Record<string, LanguageState>;
  updatedAt?: string;
  updatedBy?: string;
};
export type TranslationStatus = Record<string, LanguageState>;
export type HelpTargets = {
  applications: { id: number; name: string }[];
  pages: { id: number; name: string; applicationId?: number | null }[];
  menuItems: { id: number; title: string; applicationId?: number | null }[];
};
export type ContentLanguage = { code: string; name: string; isDefault: boolean };

/** The editor JSON travels as JSON (BACKEND-NOTES); a string is read back too, in case it ever arrives as text. */
const parseJson = (value: unknown) => {
  if (typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

export function toHelpPage(raw: any): HelpPageSummary {
  const contentsRaw = raw?.contents || raw?.texts || raw?.content || {};
  const contents: Record<string, HelpContent> = {};
  Object.entries(contentsRaw).forEach(([code, c]: [string, any]) => {
    contents[code] = {
      title: c?.title || '',
      draftJson: parseJson(c?.draftJson),
      draftHtml: c?.draftHtml || '',
      publishedHtml: c?.publishedHtml ?? null,
      publishedAt: c?.publishedAt ?? null
    };
  });
  return {
    ...raw,
    uuid: raw?.uuid,
    slug: raw?.slug || '',
    isDefault: Boolean(raw?.isDefault ?? raw?.defaultPage ?? raw?.default),
    revision: raw?.revision,
    publishedRevision: raw?.publishedRevision ?? null,
    contents,
    assignments: Array.isArray(raw?.assignments) ? raw.assignments : []
  };
}

export function toHelpPageRequest(page: HelpPage) {
  const contents: Record<string, any> = {};
  Object.entries(page.contents).forEach(([code, c]) => {
    contents[code] = { title: c.title, draftJson: c.draftJson ?? null, draftHtml: c.draftHtml };
  });
  return {
    slug: page.slug,
    isDefault: page.isDefault,
    revision: page.revision,
    contents,
    assignments: page.assignments
  };
}

/** Active languages from the central table; never a list written into the code. */
export function toContentLanguages(raw: any): ContentLanguage[] {
  const list = Array.isArray(raw) ? raw : [];
  const languages = list
    .filter(l => l && (l.languageCode || l.code))
    .map(l => ({
      code: String(l.languageCode || l.code),
      name: String(l.languageName || l.name || l.languageCode || l.code),
      isDefault: Boolean(l.defaultLanguage ?? l.isDefault)
    }));
  // The default first: it is the one every banner and page must have.
  return languages.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/** The base code i18next carries ("fr-CA" -> "fr"). */
export const uiLanguage = (language: string | undefined) => (language || 'en').split('-')[0].toLowerCase();

export function useHelpApi() {
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  return useMemo(() => {
    // Tolerant on purpose: the shell renders these calls, and a shell must not fall over a missing session helper.
    const base = () => `${getBackendUrl?.() ?? ''}/api`;
    const headers = (json = true) => getApiHeaders?.(json) ?? {};
    const cfg = (params?: Record<string, unknown>) => ({ headers: headers(), params });
    const clean = (params: Record<string, unknown>) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== ''));
    return {
      // Banners
      activeBanners: (lang: string, applicationId?: number | null) =>
        axios.get<ActiveBanner[]>(`${base()}/banners/active`, cfg(clean({ lang, applicationId }))).then(r => (Array.isArray(r.data) ? r.data : [])),
      dismissBanner: (uuid: string) => axios.post(`${base()}/banners/${encodeURIComponent(uuid)}/dismiss`, null, cfg()),
      listBanners: () => axios.get<BannerView[]>(`${base()}/admin/banners`, cfg()).then(r => r.data || []),
      saveBanner: (banner: BannerView) =>
        (banner.uuid
          ? axios.put<BannerView>(`${base()}/admin/banners/${encodeURIComponent(banner.uuid)}`, banner, cfg())
          : axios.post<BannerView>(`${base()}/admin/banners`, banner, cfg())
        ).then(r => r.data),
      deleteBanner: (uuid: string) => axios.delete(`${base()}/admin/banners/${encodeURIComponent(uuid)}`, cfg()),
      resetDismissals: (uuid: string) => axios.post(`${base()}/admin/banners/${encodeURIComponent(uuid)}/reset-dismissals`, null, cfg()),

      // Help, reading
      resolveHelp: (params: { pageId?: number | null; menuItemId?: number | null; applicationId?: number | null; lang: string }) =>
        axios.get<HelpDocument>(`${base()}/help/resolve`, cfg(clean(params))).then(r => (r.status === 204 || !r.data ? null : r.data)),
      searchHelp: (q: string, lang: string) =>
        axios.get<HelpHit[]>(`${base()}/help/pages`, cfg(clean({ q, lang }))).then(r => (Array.isArray(r.data) ? r.data : [])),
      helpPage: (slugOrUuid: string, lang: string) =>
        axios.get<HelpDocument>(`${base()}/help/pages/${encodeURIComponent(slugOrUuid)}`, cfg({ lang })).then(r => r.data),

      // Help, administration
      listHelpPages: () => axios.get(`${base()}/admin/help/pages`, cfg()).then(r => (Array.isArray(r.data) ? r.data.map(toHelpPage) : [])),
      getHelpPage: (uuid: string) => axios.get(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}`, cfg()).then(r => toHelpPage(r.data)),
      createHelpPage: (page: HelpPage) => axios.post(`${base()}/admin/help/pages`, toHelpPageRequest(page), cfg()).then(r => toHelpPage(r.data)),
      updateHelpPage: (page: HelpPage) =>
        axios.put(`${base()}/admin/help/pages/${encodeURIComponent(page.uuid)}`, toHelpPageRequest(page), cfg()).then(r => toHelpPage(r.data)),
      deleteHelpPage: (uuid: string) => axios.delete(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}`, cfg()),
      publishHelpPage: (uuid: string) =>
        axios.post(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}/publish`, null, cfg()).then(r => (r.data ? toHelpPage(r.data) : null)),
      uploadAsset: (uuid: string, file: File) => {
        const form = new FormData();
        form.append('file', file);
        // No Content-Type: the browser writes the multipart boundary itself.
        return axios
          .post<{ uuid?: string; url?: string }>(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}/assets`, form, { headers: headers(false) })
          .then(r => r.data?.url || (r.data?.uuid ? `/api/help/assets/${r.data.uuid}` : ''));
      },
      targets: () =>
        axios.get<HelpTargets>(`${base()}/admin/help/targets`, cfg()).then(r => ({
          applications: r.data?.applications || [],
          pages: r.data?.pages || [],
          menuItems: r.data?.menuItems || []
        })),
      translationStatus: (uuid: string) =>
        axios.get<TranslationStatus>(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}/translation-status`, cfg()).then(r => r.data || {}),
      translateHelpPage: (uuid: string, body: { languages?: string[]; force?: boolean } = {}) =>
        axios.post<TranslationJob>(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}/translate`, body, cfg()).then(r => r.data),
      translationJob: (uuid: string) =>
        axios
          .get<TranslationJob>(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}/translate`, cfg())
          .then(r => (r.status === 204 || !r.data ? null : r.data)),
      previewHelpPage: (uuid: string, lang: string) =>
        axios.get<HelpPreview>(`${base()}/admin/help/pages/${encodeURIComponent(uuid)}/preview`, cfg({ lang })).then(r => r.data),

      // Languages
      languages: () => cachedGet(`${base()}/languages/active`, headers()).then(toContentLanguages)
    };
  }, [getBackendUrl, getApiHeaders]);
}

export type HelpApi = ReturnType<typeof useHelpApi>;

/** The server's short code, or its sentence, for an error toast. */
export const errorCode = (error: any): string | undefined => error?.response?.data?.code;
export const errorStatus = (error: any): number | undefined => error?.response?.status;
