import { useAppBuilderStore } from '../../store';
import type { Option } from '../../components/props/fields/fieldSpec';
import { UNITS } from './timeScale';

/** The page's queries of a telemetry provider, as options of a select ("none" first). */
export const useTelemetryQueries = (providerId: string, none: string): Option[] => {
  const queries = useAppBuilderStore((s) => s.pageQueries);
  const own = Object.values(queries || {})
    .filter((q: any) => q?.kind === 'provider' && String(q.providerId || '') === providerId)
    .map((q: any) => ({ value: String(q.name), label: String(q.name) }));
  return [{ value: '', label: none }, ...own];
};

export const unitOptions = (t: (k: string, o: { defaultValue: string }) => string): Option[] => {
  const labels: Record<string, string> = {
    short: 'Number (1.2k)', percent: 'Percent (0-100)', percentunit: 'Percent (0-1)', ms: 'Milliseconds', s: 'Seconds',
    reqps: 'Requests per second', bytes: 'Bytes', none: 'As is'
  };
  return UNITS.map((u) => ({ value: u, label: t(`props.timeseries.unit.${u}`, { defaultValue: labels[u] }) }));
};
