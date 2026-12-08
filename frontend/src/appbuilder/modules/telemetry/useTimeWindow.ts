import { useCallback, useMemo, useState } from 'react';
import { requestHeaderChange, useHeaderDef, useHeaderState } from '../../pagefilters/state';
import { boundsOf, DEFAULT_ZONE, defaultLiveOf, defaultTimeOf, tokenOfBounds } from '../../pagefilters/model';
import { liveIntervalOf } from '../../store/slices/pageQuery/refreshIntervals';

export type Range = string | { from: number; to: number };
export interface Window { from: number; to: number }

const RELATIVE = /^-(\d+)([smhd])$/;
const UNIT: Record<string, number> = { s: 1000, m: 60000, h: 3600000, d: 86400000 };

/** The window a widget's own range stands for right now: a relative key (-1h) or an explicit pair of epoch ms. */
export const windowOf = (range: Range, now = Date.now()): Window => {
  if (typeof range !== 'string') return range;
  const m = RELATIVE.exec(range);
  return { from: now - (m ? Number(m[1]) * UNIT[m[2]] : 3600000), to: now };
};

/** Fields of the telemetry shapes a header filter can narrow (its `field`, else its name). */
const TELEMETRY_FIELD = /^(severity|service|host|status|name|kind|(attr|resource)\.[A-Za-z0-9_.\-/]+)$/;

/**
 * The time window of a telemetry widget. On a page with "Time range & filters" the widget follows the page: its range,
 * live interval and matching filters, and a zoom moves the whole page. Without it the widget keeps its own range.
 */
export const useTimeWindow = (defaultRange: string, liveSeconds = 5) => {
  const def = useHeaderDef();
  const header = useHeaderState();
  const follows = !!def?.time;
  const [local, setLocal] = useState<Range>(defaultRange || '-1h');
  const [localLive, setLocalLive] = useState(false);

  const token = follows ? (header.time ?? defaultTimeOf(def!.time!)) : null;
  const zone = def?.time?.timeZone || DEFAULT_ZONE;
  const liveToken = def?.live ? (header.live ?? defaultLiveOf(def.live)) : 'off';

  const now = useCallback((): Window => {
    if (token) return boundsOf(token, zone) || windowOf('-1h');
    return windowOf(local);
  }, [token, zone, local]);

  const zoom = useCallback((from: number, to: number) => {
    if (follows) requestHeaderChange({ time: tokenOfBounds(def!.time!, from, to) });
    else { setLocalLive(false); setLocal({ from: Math.round(from), to: Math.round(to) }); }
  }, [follows, def]);

  const filters = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const f of def?.filters || []) {
      const field = String((f as any).field || f.name);
      const value = header.values[f.name];
      if (value && TELEMETRY_FIELD.test(field)) out[field] = [value];
    }
    return out;
  }, [def, header.values]);

  const relative = follows ? !String(token).includes('..') : typeof local === 'string';
  const liveMs = follows ? liveIntervalOf(liveToken === 'off' ? '' : liveToken) : (localLive && relative ? Math.max(2, liveSeconds) * 1000 : null);
  return {
    follows, now, zoom, filters, liveMs, relative,
    /** changes whenever the window or its filters change (a dependency for loading) */
    key: JSON.stringify([token ?? local, filters]),
    local, setLocal: (r: Range) => { setLocal(r); if (typeof r !== 'string') setLocalLive(false); },
    localLive, setLocalLive
  };
};

export type TimeWindow = ReturnType<typeof useTimeWindow>;
