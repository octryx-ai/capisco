/** Wording and number formatting shared by the housekeeping screen. */
const UNIT_WORD = { DAYS: ['housekeeping.unit.days', 'days'], VERSIONS: ['housekeeping.unit.versions', 'per page'] };

/** One place where a key reaches i18next; every such call is invisible to static checks, so it exists once. */
export const words = (t) => (key, defaultValue, values) => t(key, { defaultValue, ...values });

/** The unit in the reader's language; an unknown one keeps its own name. */
export const unitWord = (t, unit) => {
  const word = UNIT_WORD[unit];
  return word ? t(word[0], { defaultValue: word[1] }) : String(unit || '').toLowerCase();
};

/*
 * Rules come from the server with English wording; a row under housekeeping.rule.<id> overrides it when present.
 * Without one the server's own text stands, so a new rule still reads as sentences rather than keys.
 */
export const ruleTitle = (t, rule) => t(`housekeeping.rule.${rule.id}.title`, { defaultValue: rule.title });
export const ruleExplains = (t, rule) =>
  t(`housekeeping.rule.${rule.id}.explains`, { defaultValue: rule.explains });

/** A number with thousands separators, because 882 and 88200 must not look alike. */
export const num = (value) =>
  value === null || value === undefined ? '—' : Number(value).toLocaleString();

export const when = (value) =>
  value ? String(value).replace('T', ' ').slice(0, 19) : '—';
