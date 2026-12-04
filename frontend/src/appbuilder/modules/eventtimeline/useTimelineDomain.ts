import { useMemo, useRef, useState } from 'react';
import { getPageParams } from '../../utils/textResolve';
import { setPageParam } from '../../utils/pageParams';
import type { EventRow } from './eventModel';
import { DAY, HOUR, localDate, MINUTE, startOfLocalDate } from './timeScale';

interface TimelineDomainInput {
  p: Record<string, any>;
  events: EventRow[];
  timeZone: string;
  locale: string;
  editMode: boolean;
}

/** The visible time range: from the page's from/to parameters, the default days or the data, and the user's zoom; range changes write the parameters back. */
export function useTimelineDomain({ p, events, timeZone, locale, editMode }: TimelineDomainInput) {
  const params = getPageParams();
  const fromParam = String(p.fromParam || ''),
    toParam = String(p.toParam || '');
  const initialDomain = useMemo<[number, number]>(() => {
    const from = fromParam ? startOfLocalDate(params[fromParam], timeZone) : null;
    const to = toParam ? startOfLocalDate(params[toParam], timeZone, 1) : null;
    if (from !== null && to !== null && to > from) return [from, to];
    const times = events.map(e => e.time);
    const days = parseInt(String(p.defaultDays || ''), 10);
    const end = times.length ? Math.max(...times) : Date.now();
    if (days > 0) {
      const hi = startOfLocalDate(localDate(end, timeZone), timeZone, 1) ?? end;
      return [hi - days * DAY, hi];
    }
    if (!times.length) return [end - DAY, end + HOUR];
    const lo = Math.min(...times),
      span = end - lo;
    const pad = Math.max(span * 0.04, 30 * MINUTE);
    return [lo - pad, end + pad];
  }, [events, p.defaultDays, timeZone, fromParam, toParam, params[fromParam], params[toParam]]);
  const [userDomain, setUserDomain] = useState<[number, number] | null>(null);
  const [lo, hi] = userDomain ?? initialDomain;
  const domainRef = useRef<[number, number]>([lo, hi]);
  domainRef.current = [lo, hi];

  const writeRange = (from: number, to: number) => {
    setUserDomain([from, to]);
    if (editMode) return;
    if (fromParam) setPageParam(fromParam, localDate(from, timeZone));
    if (toParam) setPageParam(toParam, localDate(to - 1, timeZone));
  };
  // Presets count back from the end of the data's last day (now when there is none)
  const rangeAnchor = useMemo(() => {
    const end = events.length ? Math.max(...events.map(e => e.time)) : Date.now();
    return startOfLocalDate(localDate(end, timeZone), timeZone, 1) ?? end;
  }, [events, timeZone]);
  const rangeDate = useMemo(() => new Intl.DateTimeFormat(locale, { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' }), [locale, timeZone]);

  return { params, setUserDomain, lo, hi, domainRef, writeRange, rangeAnchor, rangeDate };
}
