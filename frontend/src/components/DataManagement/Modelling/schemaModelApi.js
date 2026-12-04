import { getBackendUrl } from '../../../appbuilder/utils/backend';

/**
 * The backend answers on its own port in development. Without it every call hits the dev server,
 * which answers index.html with a 200 and the page fails on "filter is not a function".
 */
export const API = getBackendUrl();

export function readError(e) {
  return e?.response?.data?.message || e?.message || 'Something went wrong.';
}
