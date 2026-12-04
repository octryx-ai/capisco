import axios, { AxiosRequestHeaders } from 'axios';
import i18next from 'i18next';
import { prefetchFromLayout } from './layoutPrefetch';

export interface PageLayoutPayload {
  layoutJson?: string;
  [key: string]: any;
}

export interface PageRevision {
  id: string;
  name: string;
  timestamp: string;
  author: string;
  comment?: string;
  isPublished?: boolean;
}

export interface SaveLayoutMeta {
  author?: string;
  comment?: string;
}

/**
 * The version of each page this browser last loaded or saved. A save names it (baseVersion), so the server refuses
 * to overwrite a newer version someone else saved in the meantime (409) instead of silently replacing it.
 */
const knownVersions = new Map<string, number>();

/** Raised when the page changed since it was loaded: reload it and apply the change again. */
export class PageChangedError extends Error {
  constructor(public readonly currentVersion: number) {
    super('The page was changed since you loaded it. Reload the page and apply your change to the new version.');
    this.name = 'PageChangedError';
  }
}

export const fetchPageLayout = async (
  backendUrl: string,
  headers: AxiosRequestHeaders,
  pageId: string
): Promise<PageLayoutPayload> => {
  const response = await axios.get(`${backendUrl}/api/appbuilder/v2/pages/${pageId}/layout`, {
    headers,
    withCredentials: true,
  });
  // The tiles' reference lists and saved filter sets start NOW, in parallel,
  // instead of one round trip after the other once the tiles have mounted.
  prefetchFromLayout(pageId, response.data?.layoutJson ?? response.data?.layout);
  if (Number.isInteger(response.data?.version)) knownVersions.set(String(pageId), response.data.version);
  return response.data ?? {};
};

export const fetchPageRevisions = async (
  backendUrl: string,
  headers: AxiosRequestHeaders,
  pageId: string
): Promise<PageRevision[]> => {
  const response = await axios.get(`${backendUrl}/api/appbuilder/v2/pages/${pageId}/revisions`, {
    headers,
    withCredentials: true,
  });
  return Array.isArray(response.data) ? response.data : [];
};

export const savePageLayout = async (
  backendUrl: string,
  headers: AxiosRequestHeaders,
  pageId: string,
  layoutJson: string,
  meta?: SaveLayoutMeta
): Promise<any> => {
  const query: string[] = [];
  if (meta?.author) {
    query.push(`author=${encodeURIComponent(meta.author)}`);
  }
  if (meta?.comment) {
    query.push(`comment=${encodeURIComponent(meta.comment)}`);
  }
  // The language the author writes in: the page's texts are registered for translation as texts of that language.
  query.push(`lang=${encodeURIComponent(String(i18next.language || 'en').split('-')[0].toLowerCase())}`);
  const known = knownVersions.get(String(pageId));
  if (known !== undefined) query.push(`baseVersion=${known}`);
  const queryString = query.length ? `?${query.join('&')}` : '';

  try {
    const response = await axios.post(
      `${backendUrl}/api/appbuilder/v2/pages/${pageId}/layout${queryString}`,
      layoutJson,
      {
        headers: { ...headers, 'Content-Type': 'application/json' },
        withCredentials: true,
      }
    );
    // A draft's version number is its minor version (0.n -> n).
    if (Number.isInteger(response.data?.minorVersion)) knownVersions.set(String(pageId), response.data.minorVersion);
    return response.data;
  } catch (error: any) {
    if (error?.response?.status === 409 && error.response.data?.error === 'page.changed') {
      throw new PageChangedError(Number(error.response.data.currentVersion));
    }
    throw error;
  }
};

export const publishPageLayout = async (
  backendUrl: string,
  headers: AxiosRequestHeaders,
  pageId: string,
  author?: string
): Promise<any> => {
  const authorQuery = author ? `?author=${encodeURIComponent(author)}` : '';
  const response = await axios.post(
    `${backendUrl}/api/appbuilder/v2/pages/${pageId}/publish${authorQuery}`,
    {},
    {
      headers,
      withCredentials: true,
    }
  );
  return response.data;
};
