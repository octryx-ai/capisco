import { useEffect, useMemo } from 'react';
import { getPageParams } from '../../utils/textResolve';
import { setPageParam } from '../../utils/pageParams';
import { isoDate, parseSwitches, rangeFrom } from './graphVisuals';

/** YYYY-MM-DD (a page parameter) -> local midnight; null when it is no date. */
export const localDay = (text: string, addDays = 0): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(text || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + addDays).getTime() : null;
};

interface UseGraphDateControlsOptions {
  props: Record<string, any>;
  paramTick: number;
  editMode: boolean;
}

export function useGraphDateControls({
  props,
  paramTick,
  editMode,
}: UseGraphDateControlsOptions) {
  const fromParam = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(String(props.dateFromParam || '')) ? String(props.dateFromParam) : '';
  const toParam = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(String(props.dateToParam || '')) ? String(props.dateToParam) : '';
  const params = useMemo(() => ({ ...getPageParams() }), [paramTick]);
  const switches = useMemo(() => parseSwitches(props.controlSwitches), [props.controlSwitches]);
  useEffect(() => {
    // A default range when the page has none yet (view only - the builder never writes parameters)
    const days = parseInt(String(props.dateDefaultDays || ''), 10);
    if (editMode || !fromParam || !toParam || !(days > 0)) return;
    const now = getPageParams();
    if (now[fromParam] || now[toParam]) return;
    const to = isoDate(new Date());
    setPageParam(toParam, to);
    setPageParam(fromParam, rangeFrom(to, days) || to);
  }, [editMode, fromParam, toParam, props.dateDefaultDays]);
  const fromValue = fromParam ? params[fromParam] || '' : '';
  const toValue = toParam ? params[toParam] || '' : '';
  // One range control: presets count back from today (the page parameters are calendar days)
  const rangeStart = localDay(fromValue);
  const rangeEnd = localDay(toValue, 1);
  const todayEnd = localDay(isoDate(new Date()), 1) ?? Date.now();
  const rangeFormat = useMemo(() => new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' }), []);

  return {
    fromParam,
    toParam,
    rangeStart,
    rangeEnd,
    todayEnd,
    rangeFormat,
    switches,
    params,
  };
}
