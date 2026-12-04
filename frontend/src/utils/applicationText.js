/**
 * The name and description of an application in the reader's language: a translation key when a row exists, the
 * maintained text as fallback. The key comes from the module id or a slug of the name, which travel between
 * installations, never from the local numeric id.
 */

/** "Sales Management" -> "sales-management". */
const slug = (name) => String(name || '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

/** The key prefix of one application; both texts hang off it. */
export const applicationKey = (app) =>
  `app.${app?.moduleId || slug(app?.name) || 'unknown'}`;

export const applicationName = (translate, app) =>
  translate(`${applicationKey(app)}.name`, app?.name || '');

export const applicationDescription = (translate, app) =>
  translate(`${applicationKey(app)}.description`, app?.description || '');
