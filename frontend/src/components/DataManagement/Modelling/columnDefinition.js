/** A column definition split the way the editor needs it. */
export function splitColumn(definition) {
  let rest = String(definition || '');
  const identity = rest.includes(' IDENTITY');
  const generated = rest.includes(' GENERATED');
  rest = rest.replace(' IDENTITY', '').replace(' GENERATED', '');
  let dflt = null;
  const at = rest.indexOf(' DEFAULT ');
  if (at >= 0) { dflt = rest.slice(at + 9).trim(); rest = rest.slice(0, at); }
  const notNull = rest.endsWith(' NOT NULL');
  const type = rest.replace(/\s+NOT NULL$/, '').replace(/\s+NULL$/, '').trim();
  return { type, notNull, dflt, identity, generated };
}

export function joinColumn({ type, notNull, dflt }) {
  return `${type}${notNull ? ' NOT NULL' : ' NULL'}${dflt ? ` DEFAULT ${dflt}` : ''}`;
}
