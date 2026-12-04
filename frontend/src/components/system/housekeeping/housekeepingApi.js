import { getBackendUrl } from '../../../appbuilder/utils/backend';

/** The backend answers on its own port in development; without it the dev server returns index.html for every call. */
export const HOUSEKEEPING_API = getBackendUrl();
