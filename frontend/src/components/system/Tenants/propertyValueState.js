/** Tenant and alias forms share three property states. UNSET inherits, EMPTY overrides with an empty value, and SET stores a value. */
export const UNSET = 'unset';
export const EMPTY = 'empty';
export const SET = 'set';

export const isMany = (property) => property.cardinality === 'many';

/** A stored value as a person reads it - a list as its members, empty as empty. */
export const readable = (property, stored, emptyLabel) => {
  if (stored === null || stored === undefined) return emptyLabel;
  if (!isMany(property)) return stored === '' ? emptyLabel : stored;
  try {
    const members = JSON.parse(stored || '[]');
    return Array.isArray(members) && members.length ? members.join(' ') : emptyLabel;
  } catch {
    return stored;
  }
};

/** Stored text -> what the form edits. A list is edited as space-separated text. */
export const toFormState = (properties, stored) => {
  const modes = {};
  const texts = {};
  properties.forEach((property) => {
    const raw = (stored || {})[property.id];
    if (raw === undefined || raw === null) {
      modes[property.id] = UNSET;
      texts[property.id] = '';
      return;
    }
    let text = raw;
    if (isMany(property)) {
      try {
        const members = JSON.parse(raw || '[]');
        text = Array.isArray(members) ? members.join(' ') : raw;
      } catch {
        text = raw;
      }
    }
    modes[property.id] = text === '' ? EMPTY : SET;
    texts[property.id] = text;
  });
  return { modes, texts };
};

/** What the form holds -> what is sent. Unset properties are left out. */
export const toStored = (properties, modes, texts) => {
  const out = {};
  properties.forEach((property) => {
    const mode = modes[property.id] || UNSET;
    if (mode === UNSET) return;
    const text = mode === EMPTY ? '' : (texts[property.id] ?? '');
    out[property.id] = isMany(property)
      ? JSON.stringify(text.split(/\s+/).filter(Boolean))
      : text;
  });
  return out;
};
