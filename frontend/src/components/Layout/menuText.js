/* Resolve dynamic menu labels here so the translation seed check can account for keys stored in menu data. */
export const menuLabel = (translate, node, fallback = '') => {
  const text = (node && node.title) || fallback;
  return node && node.translationKey ? translate(node.translationKey, text) : text;
};
