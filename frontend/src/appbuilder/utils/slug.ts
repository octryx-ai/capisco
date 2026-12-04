/**
 * Slugs for friendly URLs (/app-address/page-address), from the maintained English `slug` or else the STORED name.
 * Never a translated label, so the address is the same in every language (backend: AddressSlug.java).
 */
export const slugify = (name: string): string =>
  String(name || '')
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'page';

/**
 * The address part of a page: its technical name, otherwise the display name.
 * Two pages may share a name, so the second needs a technical name to be reachable.
 */
export const pageSlug = (page: { slug?: string | null; name?: string | null } | null | undefined): string =>
  slugify(page?.slug || page?.name || '');

/** The first segment of an application's pages: its maintained address, otherwise its stored name. */
export const appSlug = (app: { slug?: string | null; name?: string | null } | null | undefined): string =>
  slugify(app?.slug || app?.name || '');

/**
 * Addresses an object still answers to besides its own: the one derived from
 * its stored name, which was its address before a maintained one was set.
 * Links and bookmarks from that time keep working and are led to the new one.
 */
export const legacySlug = (item: { slug?: string | null; name?: string | null } | null | undefined): string | null =>
  item?.slug && item?.name ? slugify(item.name) : null;

/**
 * Friendly viewer URL when the application's address and the page are known;
 * otherwise null. `appAddress` is the application's address (applicationSlug
 * from the server) - or, from an older server, its stored name.
 */
export const friendlyPageUrl = (
  appAddress: string | null | undefined,
  pageName: string | null | undefined,
  pageSlugValue?: string | null
): string | null => {
  const page = pageSlugValue || pageName;
  if (!appAddress || !page) return null;
  return `/${slugify(appAddress)}/${slugify(page)}`;
};
