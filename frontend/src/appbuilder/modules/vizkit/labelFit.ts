/**
 * Character budget of an axis label. The tolerance absorbs floating-point noise: a column sized for six characters
 * (6 × 6.6 px) divides to 5.999… and must still hold six.
 */
export const charsThatFit = (width: number, charWidth: number): number =>
  charWidth > 0 && width > 0 ? Math.floor(width / charWidth + 1e-6) : 0;

/** Cuts a label to maxChars, the last one being an ellipsis. */
export const shortenLabel = (text: string, maxChars: number): string =>
  text.length <= maxChars ? text : text.slice(0, Math.max(1, maxChars - 1)) + '…';
