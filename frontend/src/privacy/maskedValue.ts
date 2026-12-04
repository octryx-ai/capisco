/**
 * A value the server masked: it ends with a blank, '#' and a four-character tag, e.g.
 * "+1 *** ** 00 #k3fa" - see PiiMasker on the server. Such a value must not become a tel:/mailto:/web link:
 * dialling "+100…" from the visible digits and the tag would call a wrong number.
 */
const MASKED = /\s#[a-z2-7]{4}$/;

export const isMaskedValue = (value: unknown): boolean => typeof value === 'string' && MASKED.test(value);
