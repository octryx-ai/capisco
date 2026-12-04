import { milestoneTime } from '../recordtimeline/RecordTimelineComponent';
import { resolveCountry, type CountryShape } from '../countrycontext/countryModel';
import type { MappingItemDto } from '../../services/MappingListService';

export interface CountryHistoryConfig {
  countryField: string;
  timeField: string;
  observationIdField: string;
  roleField?: string;
  timeZone?: string;
}
export interface CountryObservationGroup {
  id: string;
  country: NonNullable<ReturnType<typeof resolveCountry>>;
  count: number;
  first: number;
  last: number;
  roles: string[];
}
/**
 * Count identifiable observations, never infer amounts, labels or a rate. Unknown countries remain
 * explicitly counted; duplicates cannot inflate totals.
 */
export function countryHistory(rows: Record<string, unknown>[], config: CountryHistoryConfig, shapes: CountryShape[], reference?: MappingItemDto[]) {
  if (![config.countryField, config.timeField, config.observationIdField].every(v => typeof v === 'string' && v.trim())) throw new Error('configuration');
  const seen = new Map<string, string>();
  const groups = new Map<string, CountryObservationGroup>();
  let unknown = 0,
    invalid = 0;
  for (const row of rows) {
    const rawId = row[config.observationIdField];
    const time = milestoneTime(row[config.timeField], config.timeZone);
    if (
      !['string', 'number'].includes(typeof rawId) ||
      (typeof rawId === 'number' && !Number.isFinite(rawId)) ||
      String(rawId).trim() === '' ||
      time === null
    ) {
      invalid++;
      continue;
    }
    const country = resolveCountry(row[config.countryField], shapes, reference);
    const role = config.roleField ? String(row[config.roleField] ?? '') : '';
    const id = String(rawId);
    const identity = JSON.stringify([country?.shape?.id || country?.code || String(row[config.countryField] ?? ''), String(row[config.timeField]), role]);
    if (seen.has(id)) {
      if (seen.get(id) !== identity) throw new Error('conflict');
      continue;
    }
    seen.set(id, identity);
    if (!country) {
      unknown++;
      continue;
    }
    const key = country.shape?.id || country.code;
    const previous = groups.get(key);
    if (previous) {
      previous.count++;
      previous.first = Math.min(previous.first, time);
      previous.last = Math.max(previous.last, time);
      if (role && !previous.roles.includes(role)) previous.roles.push(role);
    } else groups.set(key, { id: key, country, count: 1, first: time, last: time, roles: role ? [role] : [] });
  }
  return {
    groups: [...groups.values()].sort((a, b) => b.count - a.count || b.last - a.last || a.id.localeCompare(b.id)),
    observations: seen.size,
    unknown,
    invalid
  };
}
