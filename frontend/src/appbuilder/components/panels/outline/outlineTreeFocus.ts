/** Moves keyboard focus to the previous/next focusable row of the surrounding outline tree. */
export const focusAdjacentTreeRow = (currentEl: HTMLElement, delta: -1 | 1) => {
  const tree = currentEl.closest('.ab-tree');
  if (!tree) return;
  const rows = Array.from(tree.querySelectorAll<HTMLElement>('.ab-tree-row[tabindex="0"]'));
  const idx = rows.indexOf(currentEl);
  if (idx < 0) return;
  const next = rows[idx + delta];
  if (next) next.focus();
};
