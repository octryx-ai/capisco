import axios from 'axios';

/**
 * The language-management endpoints of /api/i18n, in one place.
 *
 * <p>Same mechanism as LanguageService and TranslationService: the backend
 * address from REACT_APP_API_URL and the stored token (it already carries
 * "Bearer ") as Authorization header.
 */
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8081';

const config = (params) => {
  const token = localStorage.getItem('auth_token');
  return {
    params,
    headers: { Authorization: token || '', 'Content-Type': 'application/json' },
  };
};

const base = `${API_URL}/api/i18n`;
const lang = (code) => encodeURIComponent(code);

/** The error code or text the backend answered, for showing. */
export const errorText = (err) =>
  err?.response?.data?.error || err?.response?.data?.message || err?.message || '';

const i18nAdminApi = {
  translator: () => axios.get(`${base}/translator`, config()).then((r) => r.data || { available: false, model: '' }),
  stats: (code) => axios.get(`${base}/languages/${lang(code)}/stats`, config()).then((r) => r.data),
  startSync: (code) => axios.post(`${base}/languages/${lang(code)}/sync`, null, config()).then((r) => r.data),
  /** The last job of the language, or null when none ran (204). */
  syncState: (code) => axios.get(`${base}/languages/${lang(code)}/sync`, config())
    .then((r) => (r.status === 204 || !r.data ? null : r.data)),
  entries: ({ language, filter = 'all', q = '', page = 0, size = 50 }) =>
    axios.get(`${base}/entries`, config({ language, filter, q, page, size }))
      .then((r) => r.data || { rows: [], total: 0, page, size }),
  saveEntry: (code, key, value) => axios.put(`${base}/entries/${lang(code)}`, { value }, config({ key })).then((r) => r.data),
  releaseEntry: (code, key) => axios.post(`${base}/entries/${lang(code)}/release`, null, config({ key })),
  glossary: () => axios.get(`${base}/glossary`, config()).then((r) => (Array.isArray(r.data) ? r.data : [])),
  saveGlossary: (entry) => axios.post(`${base}/glossary`, entry, config()).then((r) => r.data),
  deleteGlossary: (id) => axios.delete(`${base}/glossary/${encodeURIComponent(id)}`, config()),
};

export default i18nAdminApi;
