/**
 * Automatic summary captions (field names, counts, totals under a widget title) stay hidden unless the
 * author switches properties.showSummary on; hidden, the text becomes the tooltip of the title.
 */
export const showSummary = (props?: Record<string, unknown> | null): boolean => props?.showSummary === true || props?.showSummary === 'true';

/** An author-written caption: trimmed, and undefined when nothing is left so no empty line is drawn. */
export const optionalCaption = (text: unknown): string | undefined => {
  const value = typeof text === 'string' ? text.trim() : '';
  return value || undefined;
};
