/** Optional page-entry contract. Missing context must not look like an executed empty query. */
export function hasPageContext(settings: Record<string,string>, params: URLSearchParams): boolean {
  const configured = settings.requiredPageParameters?.trim();
  if (!configured) return true;
  return configured.split(',').every(name => /^[A-Za-z_]\w*$/.test(name.trim()) && Boolean(params.get(name.trim())?.trim()));
}
