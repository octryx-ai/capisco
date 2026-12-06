/** Header naming the page a workflow run starts from; the server lets the page's workspace decide which workflow runs. */
export const PAGE_HEADER = 'X-Capisco-Page';

export const pageRunHeaders = (): Record<string, string> => {
  const pageId = (window as unknown as { appBuilderPageId?: unknown }).appBuilderPageId;
  const id = Number(pageId);
  return Number.isFinite(id) && id > 0 ? { [PAGE_HEADER]: String(id) } : {};
};
