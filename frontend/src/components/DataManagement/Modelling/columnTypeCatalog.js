/**
 * Every built-in type worth declaring a column with, grouped, most common first. Geometric,
 * text-search, object identifier and internal types are left out and stay reachable via "other…".
 */
export const TYPE_GROUPS = [
  { group: 'Numbers', types: [
    { name: 'bigint' }, { name: 'integer' }, { name: 'smallint' },
    { name: 'numeric', takes: ['precision', 'scale'] },
    { name: 'double precision' }, { name: 'real' },
    { name: 'bigserial' }, { name: 'serial' }, { name: 'smallserial' },
    { name: 'money' }
  ]},
  { group: 'Text', types: [
    { name: 'text' },
    { name: 'character varying', takes: ['length'] },
    { name: 'character', takes: ['length'] }
  ]},
  { group: 'Date and time', types: [
    { name: 'date' },
    { name: 'timestamp without time zone', takes: ['precision'] },
    { name: 'timestamp with time zone', takes: ['precision'] },
    { name: 'time without time zone', takes: ['precision'] },
    { name: 'time with time zone', takes: ['precision'] },
    { name: 'interval' }
  ]},
  { group: 'True or false', types: [{ name: 'boolean' }] },
  { group: 'Structured', types: [
    { name: 'jsonb' }, { name: 'json' }, { name: 'xml' }, { name: 'uuid' }
  ]},
  { group: 'Ranges', types: [
    { name: 'int4range' }, { name: 'int8range' }, { name: 'numrange' },
    { name: 'tsrange' }, { name: 'tstzrange' }, { name: 'daterange' }
  ]},
  { group: 'Binary and bits', types: [
    { name: 'bytea' },
    { name: 'bit', takes: ['length'] },
    { name: 'bit varying', takes: ['length'] }
  ]},
  { group: 'Network', types: [
    { name: 'inet' }, { name: 'cidr' }, { name: 'macaddr' }, { name: 'macaddr8' }
  ]}
];

export const TYPES = TYPE_GROUPS.flatMap(g => g.types);

/** The base name and its parameters, out of a written type. */
export function readType(text) {
  const value = String(text || '').trim();
  const match = /^(.+?)\s*\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\)$/.exec(value);
  if (!match) {
    return { base: value, first: '', second: '' };
  }
  return { base: match[1].trim(), first: match[2], second: match[3] || '' };
}

export function writeType(base, first, second) {
  const known = TYPES.find(t => t.name === base);
  if (!known?.takes?.length) return base;
  if (!first) return base;
  return known.takes.length > 1 && second
    ? `${base}(${first},${second})`
    : `${base}(${first})`;
}
