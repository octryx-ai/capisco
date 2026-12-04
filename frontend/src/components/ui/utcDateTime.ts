/** Native datetime-local digits are UTC in these controls, never browser-local time.
 * Pure conversion/props only: rendering an existing value cannot rewrite its stored pin.
 */
const nativePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;
const storedPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/;

function utcMilliseconds(parts: RegExpMatchArray): number | null {
  const [year, month, day, hour, minute] = parts.slice(1, 6).map(Number);
  const second = Number(parts[6] || 0); const millis = Number((parts[7] || '').padEnd(3, '0').slice(0, 3));
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  // Date.UTC treats years 0..99 as 1900..1999. UTC setters preserve their real year.
  const date = new Date(0); date.setUTCFullYear(year, month - 1, day); date.setUTCHours(hour, minute, second, millis);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day
    || date.getUTCHours() !== hour || date.getUTCMinutes() !== minute || date.getUTCSeconds() !== second || date.getUTCMilliseconds() !== millis) return null;
  return date.getTime();
}

function storedMilliseconds(value: string): number | null {
  const parts = value.match(storedPattern); if (!parts) return null;
  const wall = utcMilliseconds(parts); if (wall === null) return null;
  const offset = parts[8]; if (offset === 'Z') return wall;
  const hours = Number(offset.slice(1, 3)); const minutes = Number(offset.slice(4, 6));
  if (hours > 23 || minutes > 59) return null;
  return wall - (offset[0] === '+' ? 1 : -1) * (hours * 60 + minutes) * 60000;
}

function nativeDigits(milliseconds: number): string | undefined {
  const date = new Date(milliseconds);
  if (!Number.isFinite(milliseconds) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return undefined;
  return date.toISOString().slice(0, -1);
}

/** Display explicit-zone stored timestamps as UTC; callers keep the original string untouched. */
export function storedISOToUTCInput(value: string): string {
  const milliseconds = storedMilliseconds(value); return milliseconds === null ? '' : nativeDigits(milliseconds) || '';
}

/** Selection changes emit canonical ISO Z. Empty/invalid selections stay empty, never 'now'. */
export function utcInputToISO(value: string): string {
  const parts = value.match(nativePattern); if (!parts) return '';
  const milliseconds = utcMilliseconds(parts);
  return milliseconds === null ? '' : new Date(milliseconds).toISOString();
}

/** Exclusive bounds align with the native millisecond step, including day/year boundaries. */
export function exclusiveUTCBound(value: string, deltaMilliseconds: -1 | 1): string | undefined {
  const milliseconds = storedMilliseconds(value); return milliseconds === null ? undefined : nativeDigits(milliseconds + deltaMilliseconds);
}

/** Spread on the existing shared Input so Field's invalid styling and a11y remain intact. */
export function utcDateTimeInputProps(value: string, bounds: {after?: string; before?: string} = {}) {
  return {type: 'datetime-local' as const, step: '0.001', value: storedISOToUTCInput(value),
    min: bounds.after ? exclusiveUTCBound(bounds.after, 1) : undefined,
    max: bounds.before ? exclusiveUTCBound(bounds.before, -1) : undefined};
}

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();
function zoneOffsetMilliseconds(milliseconds: number, timeZone: string): number | null {
  let formatter = zoneFormatters.get(timeZone);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat('en-GB', {timeZone, calendar: 'iso8601', numberingSystem: 'latn', hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'});
    } catch { return null; }
    if (zoneFormatters.size >= 32) zoneFormatters.delete(zoneFormatters.keys().next().value as string);
    zoneFormatters.set(timeZone, formatter);
  }
  const v = Object.fromEntries(formatter.formatToParts(new Date(milliseconds)).map(p => [p.type, p.value]));
  const wall = new Date(0); wall.setUTCFullYear(Number(v.year), Number(v.month) - 1, Number(v.day));
  wall.setUTCHours(Number(v.hour), Number(v.minute), Number(v.second), 0);
  return wall.getTime() - (milliseconds - (((milliseconds % 1000) + 1000) % 1000));
}

/** Digits for a native datetime-local control showing the stored instant as wall clock of `timeZone`
 * (minutes only when seconds and milliseconds are zero). Invalid value or zone -> ''. */
export function storedISOToZoneInput(value: string, timeZone: string): string {
  const milliseconds = storedMilliseconds(value); if (milliseconds === null) return '';
  const offset = zoneOffsetMilliseconds(milliseconds, timeZone); if (offset === null) return '';
  const digits = nativeDigits(milliseconds + offset) || '';
  return digits.endsWith(':00.000') ? digits.slice(0, 16) : digits;
}

/** Wall clock typed in `timeZone` -> canonical ISO Z; a time skipped by a DST change moves forward by the gap and
 * a repeated hour resolves to the earlier instant. Empty or invalid input stays empty. */
export function zoneInputToISO(value: string, timeZone: string): string {
  const parts = value.match(nativePattern); if (!parts) return '';
  const wall = utcMilliseconds(parts); if (wall === null) return '';
  // Offsets a day around the wall clock cover both sides of any DST change.
  const offsets = [wall - 86400000, wall, wall + 86400000].map(ms => zoneOffsetMilliseconds(ms, timeZone));
  if (offsets.some(o => o === null)) return '';
  const candidates = (offsets as number[]).map(o => wall - o);
  const exact = candidates.filter(c => c + zoneOffsetMilliseconds(c, timeZone)! === wall).sort((a, b) => a - b);
  const milliseconds = exact.length ? exact[0] : wall - Math.min(...(offsets as number[]));
  if (!Number.isFinite(milliseconds) || nativeDigits(milliseconds) === undefined) return '';
  return new Date(milliseconds).toISOString();
}
