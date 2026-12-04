// Internal version number: major * 1000 + minor (publish creates major.0,
// drafts are 0.minor). The revisions API returns the id as "major.minor".
export const internalVersion = (idStr) => {
  const [major, minor] = String(idStr || '0.0').split('.').map((n) => parseInt(n, 10) || 0);
  return major * 1000 + minor;
};

// Show the internal number (major*1000+minor) as "major.minor": 24000 -> 24.0, 35 -> 0.35
export const formatVersion = (n) => (typeof n === 'number' && n > 0)
  ? `${Math.floor(n / 1000)}.${n % 1000}`
  : '0.0';
