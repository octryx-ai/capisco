/** The node to select when a grid shows exactly one row and asks for it (autoSelectSingleRow); null otherwise. */
export const onlyRowToSelect = (api: any, enabled: boolean): any | null => {
  if (!enabled || !api || api.isDestroyed?.()) return null;
  if ((api.getSelectedNodes?.() || []).length > 0) return null;
  if (api.getDisplayedRowCount?.() !== 1) return null;
  const node = api.getDisplayedRowAtIndex?.(0);
  return node?.data && typeof node.setSelected === 'function' ? node : null;
};
