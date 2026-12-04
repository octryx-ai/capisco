/**
 * Time zones in one place: the default zone is the viewer's browser zone (UTC when the browser does not say), and
 * every zone picker offers the full IANA list the runtime knows.
 */

export const FALLBACK_TIME_ZONE = 'UTC';

/** True when Intl accepts the name as a time zone. */
export const isValidTimeZone = (zone: unknown): zone is string => {
  if (typeof zone !== 'string' || !zone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone.trim() });
    return true;
  } catch {
    return false;
  }
};

/** The browser's IANA zone, or UTC when it is unknown or not usable. */
export const browserTimeZone = (): string => {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(zone) ? zone : FALLBACK_TIME_ZONE;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
};

/** A configured zone when it is valid, else the given fallback (the browser zone by default). */
export const timeZoneOr = (zone: unknown, fallback: string = browserTimeZone()): string =>
  isValidTimeZone(zone) ? zone.trim() : fallback;

/** Used only where the runtime cannot list its zones. */
const FALLBACK_LIST = [
  'UTC',
  'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York', 'America/Sao_Paulo',
  'Europe/London', 'Europe/Paris', 'Europe/Istanbul', 'Africa/Lagos', 'Africa/Johannesburg',
  'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland'
];

/**
 * Every IANA zone the runtime knows (Intl.supportedValuesOf), UTC first; the browser zone and any extra zones
 * (e.g. the one already configured) are always included.
 */
export const timeZoneList = (...extra: Array<string | undefined | null>): string[] => {
  let zones: string[] = [];
  try {
    const supported = (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    zones = typeof supported === 'function' ? supported('timeZone') : [];
  } catch {
    zones = [];
  }
  if (!zones.length) zones = FALLBACK_LIST;
  const rest = new Set<string>([...zones, browserTimeZone(), ...extra.filter((z): z is string => isValidTimeZone(z)).map(z => z.trim())]);
  rest.delete(FALLBACK_TIME_ZONE);
  return [FALLBACK_TIME_ZONE, ...Array.from(rest).sort()];
};
